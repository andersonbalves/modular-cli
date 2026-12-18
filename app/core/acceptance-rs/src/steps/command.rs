//! Running the CLI: plain, interrupted and concurrent executions, and their exit status.

use super::{Definition, Outcome, ensure, number, step, timed};
use crate::harness::{self, REGISTRY, split_arguments};
use crate::processes::CliResult;
use crate::world::{LocalServer, World};
use std::sync::mpsc;
use std::time::{Duration, Instant};

fn expand_home(world: &World, line: &str) -> String {
    match &world.home {
        Some(home) => line.replace("{cliHome}", &home.to_string_lossy()),
        None => line.to_owned(),
    }
}

fn run_line(world: &mut World, line: &str) -> Outcome {
    let mut expanded = expand_home(world, line);
    if let Some(server) = &world.third_party {
        expanded = expanded.replace("{terceiros}", &format!("{}/dados", server.url));
    }
    let running = world.start_cli(&split_arguments(&expanded))?;
    world.result = Some(running.finished(world.deadline())?);
    Ok(())
}

fn interrupt(world: &mut World, line: &str, marker: &str, twice: bool) -> Outcome {
    let running = world.start_cli(&split_arguments(line))?;
    running
        .stderr_contains(marker, world.deadline())
        .map_err(|failure| {
            format!(
                "node: encerrou sem o marcador esperado\nstderr: {}\nstdout: {}",
                world.safe(&failure.stderr),
                world.safe(&failure.stdout)
            )
        })?;
    running.signal(libc::SIGINT);
    if twice {
        std::thread::sleep(Duration::from_millis(300));
        running.signal(libc::SIGINT);
    }
    world.result = Some(running.finished(world.deadline())?);
    Ok(())
}

/// Watch mode: waits for the first run to finish, rewrites a CLI home file, waits for the new run, then Ctrl+C.
fn rewrite_and_interrupt(
    world: &mut World,
    line: &str,
    relative: &str,
    content: &str,
    ready: &str,
    done: &str,
) -> Outcome {
    let running = world.start_cli(&split_arguments(line))?;
    let wait = |world: &World, marker: &str| {
        running
            .stderr_contains(marker, world.deadline())
            .map_err(|failure| format!("node: sem o marcador {marker}: {}", failure.stderr))
    };
    wait(world, ready)?;
    let target = world.cli_home()?.join(relative);
    std::fs::write(&target, content).map_err(|error| format!("{}: {error}", target.display()))?;
    wait(world, done)?;
    // The new run ends by itself right after its output; Ctrl+C while the supervisor waits leaves it.
    std::thread::sleep(Duration::from_millis(1000));
    running.signal(libc::SIGINT);
    world.result = Some(running.finished(world.deadline())?);
    Ok(())
}

fn concurrently(world: &mut World, line: &str) -> Outcome {
    let args = split_arguments(&expand_home(world, line));
    let first = world.start_cli(&args)?;
    let second = world.start_cli(&args)?;
    world.concurrent = vec![
        first.finished(world.deadline())?,
        second.finished(world.deadline())?,
    ];
    world.result = world.concurrent.first().cloned();
    Ok(())
}

/// A registry that answers the metadata from Verdaccio and never delivers the tarball, so the
/// SIGINT arrives while npm is downloading into the new generation.
fn interrupt_download(world: &mut World, line: &str) -> Outcome {
    let (reached, download) = mpsc::channel();
    let mut held = Vec::new();
    let server = LocalServer::start(move |request, origin| {
        if request.url().ends_with(".tgz") {
            held.push(request);
            let _ = reached.send(());
            return;
        }
        let path = request.url().trim_start_matches('/').to_owned();
        let upstream = harness::http()
            .get(format!("{REGISTRY}{path}"))
            .call()
            .and_then(|mut response| {
                let status = response.status().as_u16();
                Ok((status, response.body_mut().read_to_string()?))
            });
        let _ = match upstream {
            Ok((status, body)) => {
                let header = tiny_http::Header::from_bytes("content-type", "application/json")
                    .expect("static header");
                request.respond(
                    tiny_http::Response::from_string(body.replace(REGISTRY, &format!("{origin}/")))
                        .with_status_code(status)
                        .with_header(header),
                )
            }
            Err(_) => request.respond(tiny_http::Response::empty(502)),
        };
    })?;
    let registry = format!("{}/", server.url);
    world.third_party = Some(server);
    // An empty cache: otherwise npm serves the tarball from disk and never downloads it.
    let cache = world.cli_home()?.join(".npm-cache");
    world.env.insert(
        "npm_config_cache".to_owned(),
        cache.to_string_lossy().into_owned(),
    );

    let mut args = vec![harness::entry(&world.core)];
    args.extend(split_arguments(line));
    args.extend(["--registry".to_owned(), registry]);
    let running = world.start("node", &args)?;
    loop {
        if download.try_recv().is_ok() {
            break;
        }
        if let Some(failure) = running.exited() {
            return Err(format!(
                "a CLI encerrou antes do download:\n{}\n{}",
                world.safe(&failure.stderr),
                world.safe(&failure.stdout)
            ));
        }
        ensure(Instant::now() < world.deadline(), || {
            "o download não começou antes do prazo do passo".to_owned()
        })?;
        std::thread::sleep(Duration::from_millis(10));
    }
    running.signal(libc::SIGINT);
    world.result = Some(running.finished(world.deadline())?);
    Ok(())
}

fn exit_code(world: &mut World, args: &[String], _: Option<&str>) -> Outcome {
    let expected = number(&args[0])?;
    let last = world.last()?;
    ensure(last.exit.code == Some(expected), || {
        format!(
            "código {:?}, esperado {expected}\nstdout:\n{}\nstderr:\n{}",
            last.exit.code,
            world.safe(&last.stdout),
            world.safe(&last.stderr)
        )
    })
}

fn both_succeed(world: &mut World, args: &[String], _: Option<&str>) -> Outcome {
    let code = number(&args[0])?;
    ensure(world.concurrent.len() == 2, || {
        "esperava 2 resultados concorrentes".to_owned()
    })?;
    for result in &world.concurrent {
        ensure(result.exit.code == Some(code), || {
            let output = if result.stderr.is_empty() {
                &result.stdout
            } else {
                &result.stderr
            };
            world.safe(output)
        })?;
        ensure(result.stdout.contains(&args[1]), || {
            world.safe(&result.stdout)
        })?;
    }
    Ok(())
}

fn one_loses(world: &mut World, args: &[String], _: Option<&str>) -> Outcome {
    let (ok, err) = (number(&args[0])?, number(&args[1])?);
    ensure(world.concurrent.len() == 2, || {
        "esperava 2 resultados concorrentes".to_owned()
    })?;
    let with = |code: i32| -> Option<&CliResult> {
        world.concurrent.iter().find(|r| r.exit.code == Some(code))
    };
    let (Some(_), Some(loser)) = (with(ok), with(err)) else {
        let codes: Vec<_> = world.concurrent.iter().map(|r| r.exit.code).collect();
        return Err(format!("códigos recebidos: {codes:?}"));
    };
    let parsed: serde_json::Value =
        serde_json::from_str(&loser.stdout).map_err(|e| e.to_string())?;
    let code = parsed["error"]["code"].as_str();
    ensure(code == Some(args[2].as_str()), || {
        format!("erro {code:?}, esperado {}", args[2])
    })
}

pub fn definitions() -> Vec<Definition> {
    vec![
        timed("executo {string}", 140, |w, a, _| run_line(w, &a[0])),
        step("executo {string} sem argumentos", |w, _, _| {
            let running = w.start_cli(&[])?;
            w.result = Some(running.finished(w.deadline())?);
            Ok(())
        }),
        timed(
            "executo {string} e envio SIGINT quando o stderr contiver {string}",
            30,
            |w, a, _| interrupt(w, &a[0], &a[1], false),
        ),
        timed(
            "executo {string} e envio SIGINT duas vezes quando o stderr contiver {string}",
            30,
            |w, a, _| interrupt(w, &a[0], &a[1], true),
        ),
        timed(
            "executo {string}, reescrevo {string} com {string} quando o stderr contiver {string} e envio SIGINT quando o stderr contiver {string}",
            30,
            |w, a, _| rewrite_and_interrupt(w, &a[0], &a[1], &a[2], &a[3], &a[4]),
        ),
        timed(
            "executo {string} concorrentemente duas vezes",
            60,
            |w, a, _| concurrently(w, &a[0]),
        ),
        timed(
            "executo {string} e envio SIGINT durante o download",
            60,
            |w, a, _| interrupt_download(w, &a[0]),
        ),
        step("o código de saída é {int}", exit_code),
        step(
            "ambas as execuções concorrentes têm código {int} e contêm {string}",
            both_succeed,
        ),
        step(
            "uma execução concorrente termina com código {int} e a outra com código {int} e erro {string}",
            one_loses,
        ),
    ]
}
