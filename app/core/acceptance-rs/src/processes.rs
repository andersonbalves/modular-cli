//! Every process one scenario starts, observed until it and its pipes are gone.

use crate::report::Exit;
use std::collections::BTreeMap;
use std::io::Read;
use std::process::{Command, Stdio};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

/// How long a killed child may keep its pipes open before the scenario stops waiting for them.
const PIPE_GRACE: Duration = Duration::from_secs(1);

#[derive(Debug, Clone)]
pub struct CliResult {
    pub exit: Exit,
    pub stdout: String,
    pub stderr: String,
}

#[derive(Default)]
struct State {
    stdout: Vec<u8>,
    stderr: Vec<u8>,
    open_pipes: u8,
    exit: Option<Exit>,
}

impl State {
    fn closed(&self) -> bool {
        self.open_pipes == 0 && self.exit.is_some()
    }

    fn result(&self) -> CliResult {
        CliResult {
            exit: self.exit.clone().expect("closed process"),
            stdout: String::from_utf8_lossy(&self.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&self.stderr).into_owned(),
        }
    }
}

type Shared = Arc<(Mutex<State>, Condvar)>;

#[derive(Clone)]
pub struct Running {
    pid: i32,
    shared: Shared,
}

fn signal_name(signal: i32) -> String {
    match signal {
        libc::SIGINT => "SIGINT".to_owned(),
        libc::SIGKILL => "SIGKILL".to_owned(),
        libc::SIGTERM => "SIGTERM".to_owned(),
        libc::SIGSEGV => "SIGSEGV".to_owned(),
        libc::SIGABRT => "SIGABRT".to_owned(),
        other => format!("SIG{other}"),
    }
}

fn drain(mut pipe: impl Read + Send + 'static, shared: Shared, stderr: bool) {
    std::thread::spawn(move || {
        let mut chunk = [0_u8; 8192];
        loop {
            let read = pipe.read(&mut chunk).unwrap_or(0);
            let mut state = shared.0.lock().expect("process lock");
            if read == 0 {
                state.open_pipes -= 1;
                shared.1.notify_all();
                return;
            }
            let buffer = if stderr {
                &mut state.stderr
            } else {
                &mut state.stdout
            };
            buffer.extend_from_slice(&chunk[..read]);
            shared.1.notify_all();
        }
    });
}

impl Running {
    pub fn spawn(
        command: &str,
        args: &[String],
        env: &BTreeMap<String, String>,
    ) -> Result<Self, String> {
        let inherited = |name: &str| std::env::var(name).unwrap_or_default();
        let mut child = Command::new(command)
            .args(args)
            .env_clear()
            .env("PATH", inherited("PATH"))
            .env("HOME", inherited("HOME"))
            .envs(env)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("{command}: could not be started ({})", e.kind()))?;
        let shared: Shared = Arc::default();
        shared.0.lock().expect("process lock").open_pipes = 2;
        drain(
            child.stdout.take().expect("piped"),
            Arc::clone(&shared),
            false,
        );
        drain(
            child.stderr.take().expect("piped"),
            Arc::clone(&shared),
            true,
        );
        let pid = i32::try_from(child.id()).map_err(|e| e.to_string())?;
        let waiter = Arc::clone(&shared);
        std::thread::spawn(move || {
            let status = child.wait();
            let exit = match status {
                Ok(status) => {
                    use std::os::unix::process::ExitStatusExt;
                    Exit {
                        code: status.code(),
                        signal: status.signal().map(signal_name),
                    }
                }
                Err(_) => Exit {
                    code: None,
                    signal: None,
                },
            };
            waiter.0.lock().expect("process lock").exit = Some(exit);
            waiter.1.notify_all();
        });
        Ok(Self { pid, shared })
    }

    /// Waits until `ready` answers or the deadline passes.
    fn wait_for<T>(
        &self,
        deadline: Instant,
        mut ready: impl FnMut(&State) -> Option<T>,
    ) -> Option<T> {
        let mut state = self.shared.0.lock().expect("process lock");
        loop {
            if let Some(value) = ready(&state) {
                return Some(value);
            }
            let left = deadline.checked_duration_since(Instant::now())?;
            state = self
                .shared
                .1
                .wait_timeout(state, left)
                .expect("process lock")
                .0;
        }
    }

    pub fn finished(&self, deadline: Instant) -> Result<CliResult, String> {
        self.wait_for(deadline, |state| state.closed().then(|| state.result()))
            .ok_or_else(|| "the process did not finish before the step deadline".to_owned())
    }

    /// Resolves once stderr carries `marker`; fails as soon as the process exits without it.
    pub fn stderr_contains(&self, marker: &str, deadline: Instant) -> Result<(), CliFailure> {
        self.wait_for(deadline, |state| {
            if String::from_utf8_lossy(&state.stderr).contains(marker) {
                return Some(Ok(()));
            }
            state.exit.as_ref().map(|_| Err(CliFailure::of(state)))
        })
        .unwrap_or_else(|| Err(CliFailure::of(&self.shared.0.lock().expect("process lock"))))
    }

    pub fn signal(&self, signal: i32) {
        if self.shared.0.lock().expect("process lock").exit.is_none() {
            // SAFETY: the child has not been reaped, so the pid still names it.
            unsafe { libc::kill(self.pid, signal) };
        }
    }

    pub fn exited(&self) -> Option<CliFailure> {
        let state = self.shared.0.lock().expect("process lock");
        state.closed().then(|| CliFailure::of(&state))
    }

    /// Kills what is still alive and waits for it; returns how it ended.
    pub fn stop(&self) -> Option<Exit> {
        self.signal(libc::SIGKILL);
        let deadline = Instant::now() + PIPE_GRACE;
        self.wait_for(deadline, |state| state.closed().then_some(()));
        self.shared.0.lock().expect("process lock").exit.clone()
    }
}

/// Output of a process that did not do what a step waited for.
pub struct CliFailure {
    pub stdout: String,
    pub stderr: String,
}

impl CliFailure {
    fn of(state: &State) -> Self {
        Self {
            stdout: String::from_utf8_lossy(&state.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&state.stderr).into_owned(),
        }
    }
}
