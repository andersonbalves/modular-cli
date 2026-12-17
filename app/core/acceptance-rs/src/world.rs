//! Per-scenario state: the CLI home, the environment, processes and local servers.

use crate::harness::{self, excerpt};
use crate::processes::{CliResult, Running};
use crate::report::Exit;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// A local HTTP server owned by one scenario.
pub struct LocalServer {
    server: Arc<tiny_http::Server>,
    pub url: String,
    thread: Option<JoinHandle<()>>,
}

impl LocalServer {
    /// Serves every request with `handle`; a request it keeps is never answered.
    pub fn start(
        mut handle: impl FnMut(tiny_http::Request, &str) + Send + 'static,
    ) -> Result<Self, String> {
        let server = Arc::new(tiny_http::Server::http("127.0.0.1:0").map_err(|e| e.to_string())?);
        let port = server.server_addr().to_ip().ok_or("no address")?.port();
        let url = format!("http://127.0.0.1:{port}");
        let (incoming, origin) = (Arc::clone(&server), url.clone());
        let thread = std::thread::spawn(move || {
            for request in incoming.incoming_requests() {
                handle(request, &origin);
            }
        });
        Ok(Self {
            server,
            url,
            thread: Some(thread),
        })
    }
}

impl Drop for LocalServer {
    fn drop(&mut self) {
        self.server.unblock();
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

pub type Headers = Vec<(String, String)>;

pub struct World {
    pub core: PathBuf,
    template: PathBuf,
    pub home: Option<PathBuf>,
    pub env: BTreeMap<String, String>,
    processes: Vec<Running>,
    pub result: Option<CliResult>,
    pub concurrent: Vec<CliResult>,
    pub identity: Option<LocalServer>,
    pub trace_id: Option<String>,
    pub third_party: Option<LocalServer>,
    pub third_party_requests: Arc<Mutex<Vec<Headers>>>,
    pub install_prefix: Option<tempfile::TempDir>,
    pub installed_bin: Option<String>,
    pub installed_version: Option<String>,
    pub picture: Option<Vec<String>>,
    home_dir: Option<tempfile::TempDir>,
    deadline: Instant,
}

impl World {
    pub fn new(core: &Path, template: &Path) -> Self {
        Self {
            core: core.to_path_buf(),
            template: template.to_path_buf(),
            home: None,
            env: BTreeMap::new(),
            processes: Vec::new(),
            result: None,
            concurrent: Vec::new(),
            identity: None,
            trace_id: None,
            third_party: None,
            third_party_requests: Arc::default(),
            install_prefix: None,
            installed_bin: None,
            installed_version: None,
            picture: None,
            home_dir: None,
            deadline: Instant::now(),
        }
    }

    pub fn begin_step(&mut self, timeout: Duration) {
        self.deadline = Instant::now() + timeout;
    }

    pub fn deadline(&self) -> Instant {
        self.deadline
    }

    /// A fresh CLI home: a copy of the installed fixtures, or empty.
    pub fn make_home(&mut self, with_fixtures: bool) -> Result<(), String> {
        let directory = tempfile::Builder::new()
            .prefix("modular-cli-acceptance-")
            .tempdir()
            .map_err(|e| e.to_string())?;
        if with_fixtures {
            harness::copy_tree(&self.template, directory.path()).map_err(|e| e.to_string())?;
        }
        self.use_home(directory);
        Ok(())
    }

    pub fn use_home(&mut self, directory: tempfile::TempDir) {
        let path = directory.path().to_path_buf();
        self.env.insert(
            "MODULAR_CLI_HOME".to_owned(),
            path.to_string_lossy().into_owned(),
        );
        self.home = Some(path);
        self.home_dir = Some(directory);
    }

    /// A path inside an empty home: nothing exists there until something creates it.
    pub fn use_absent_home(&mut self) -> Result<(), String> {
        self.make_home(false)?;
        let path = self.cli_home()?.join("inexistente");
        self.env.insert(
            "MODULAR_CLI_HOME".to_owned(),
            path.to_string_lossy().into_owned(),
        );
        self.home = Some(path);
        Ok(())
    }

    pub fn cli_home(&self) -> Result<&Path, String> {
        self.home
            .as_deref()
            .ok_or_else(|| "Defina o diretório da CLI antes de executar.".to_owned())
    }

    pub fn last(&self) -> Result<&CliResult, String> {
        self.result
            .as_ref()
            .ok_or_else(|| "Nenhum comando foi executado ainda.".to_owned())
    }

    /// Starts an executable owned by this scenario: teardown kills it and waits for it.
    pub fn start(&mut self, command: &str, args: &[String]) -> Result<Running, String> {
        let mut env = BTreeMap::from([
            (
                "NPM_CONFIG_USERCONFIG".to_owned(),
                harness::npmrc(&self.core),
            ),
            ("npm_config_fetch_retries".to_owned(), "0".to_owned()),
        ]);
        env.extend(self.env.clone());
        let running = Running::spawn(command, args, &env)?;
        self.processes.push(running.clone());
        Ok(running)
    }

    /// Runs the test entry with the same CLI code as the shipped binary (fixture policy).
    pub fn start_cli(&mut self, args: &[String]) -> Result<Running, String> {
        let full: Vec<String> = std::iter::once(harness::entry(&self.core))
            .chain(args.iter().cloned())
            .collect();
        self.start("node", &full)
    }

    /// Output of a launch as it may appear in a failure message: redacted and bounded.
    pub fn safe(&self, output: &str) -> String {
        let secrets: Vec<String> = self
            .env
            .iter()
            .filter(|(name, _)| harness::is_sensitive(name))
            .map(|(_, value)| value.clone())
            .collect();
        excerpt(output, &secrets)
    }

    /// Processes first: they use the local servers and write to the directories removed below.
    pub fn dispose(mut self) -> (Vec<Exit>, Option<String>) {
        let mut exits: Vec<Exit> = self.processes.iter().filter_map(Running::stop).collect();
        exits.sort();
        self.identity = None;
        self.third_party = None;
        let errors: Vec<String> = [self.home_dir.take(), self.install_prefix.take()]
            .into_iter()
            .flatten()
            .filter_map(|directory| remove(directory.path()).err())
            // A scenario may uninstall the CLI home itself.
            .filter(|error| error.kind() != std::io::ErrorKind::NotFound)
            .map(|error| error.to_string())
            .collect();
        (exits, errors.into_iter().next())
    }
}

/// How long a removal is retried: the CLI's detached telemetry worker is not one of the
/// scenario's processes and may still be writing into its home.
const REMOVAL_GRACE: Duration = Duration::from_secs(5);

fn remove(directory: &Path) -> std::io::Result<()> {
    let deadline = Instant::now() + REMOVAL_GRACE;
    loop {
        match std::fs::remove_dir_all(directory) {
            Err(error)
                if error.kind() == std::io::ErrorKind::DirectoryNotEmpty
                    && Instant::now() < deadline =>
            {
                std::thread::sleep(Duration::from_millis(100));
            }
            result => return result,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_a_directory_that_is_still_being_written_into() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().to_owned();
        let writer = std::thread::spawn(move || {
            let end = Instant::now() + Duration::from_millis(600);
            let mut n = 0;
            while Instant::now() < end {
                let _ = std::fs::write(path.join(n.to_string()), "");
                n += 1;
            }
        });
        std::thread::sleep(Duration::from_millis(50));

        remove(directory.path()).unwrap();

        writer.join().unwrap();
        assert!(!directory.path().exists());
    }
}
