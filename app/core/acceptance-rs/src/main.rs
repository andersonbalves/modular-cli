//! `acceptance-runner [--workers N] [--tags EXPR] [--report FILE] [--dry-run] [PATH...]`
//! Paths are relative to `app/core/acceptance`; without them every feature runs.

use modular_cli_acceptance_runner::discovery::{discover, select};
use modular_cli_acceptance_runner::engine::{duplicates, run};
use modular_cli_acceptance_runner::harness::{acceptance_dir, build_template};
use modular_cli_acceptance_runner::report::{Interval, Status, SuiteReport};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::Instant;

struct Options {
    workers: usize,
    tags: Option<String>,
    report: Option<PathBuf>,
    dry_run: bool,
    paths: Vec<String>,
}

fn options(mut args: impl Iterator<Item = String>) -> Result<Options, String> {
    let mut parsed = Options {
        workers: 1,
        tags: None,
        report: None,
        dry_run: false,
        paths: Vec::new(),
    };
    while let Some(argument) = args.next() {
        let mut value = || args.next().ok_or(format!("{argument} needs a value"));
        match argument.as_str() {
            "--workers" => {
                parsed.workers = value()?.parse().map_err(|e| format!("--workers: {e}"))?;
            }
            "--tags" => parsed.tags = Some(value()?),
            "--report" => parsed.report = Some(PathBuf::from(value()?)),
            "--dry-run" => parsed.dry_run = true,
            flag if flag.starts_with("--") => return Err(format!("unknown option {flag}")),
            path => parsed.paths.push(path.to_owned()),
        }
    }
    if parsed.workers == 0 {
        return Err("--workers must be at least 1".to_owned());
    }
    if parsed.paths.is_empty() {
        parsed.paths.push("features".to_owned());
    }
    Ok(parsed)
}

fn execute(options: &Options) -> Result<bool, String> {
    let origin = Instant::now();
    let elapsed = || origin.elapsed().as_secs_f64() * 1000.0;
    let core = Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .ok_or("the runner must live in app/core")?;
    let all = discover(&acceptance_dir(core), &options.paths)?;
    let selected = select(&all, options.tags.as_deref())?;
    if options.dry_run {
        for case in &selected {
            println!("{}", case.id);
        }
        return Ok(duplicates(&selected).is_empty());
    }
    let phase = |phase, start_ms, end_ms| Interval {
        phase,
        worker: "0".to_owned(),
        start_ms,
        end_ms,
    };
    let started = elapsed();
    let template = build_template(core)?;
    let mut phases = vec![phase("setup", started, elapsed())];
    let (cases, intervals) = run(&selected, options.workers, core, template.path(), origin);
    phases.extend(intervals);
    let finishing = elapsed();
    template.close().map_err(|e| e.to_string())?;
    phases.push(phase("teardown", finishing, elapsed()));

    let repeated = duplicates(&selected);
    let failed: Vec<_> = cases
        .iter()
        .filter(|c| c.status != Status::Passed)
        .collect();
    for case in &failed {
        for step in case.steps.iter().filter(|s| s.status != Status::Passed) {
            if step.status == Status::Skipped {
                continue;
            }
            println!(
                "{} {:?}: {}\n{}",
                case.id,
                step.status,
                step.text,
                step.message.as_deref().unwrap_or("")
            );
        }
    }
    for id in &repeated {
        println!("{id}: duplicate case");
    }
    println!(
        "{} scenarios ({} passed, {} failed) in {:.1}s",
        cases.len(),
        cases.len() - failed.len(),
        failed.len(),
        elapsed() / 1000.0
    );
    let success = failed.is_empty() && repeated.is_empty();
    if let Some(path) = &options.report {
        let report = SuiteReport {
            runner: "rust",
            workers: options.workers,
            success,
            total_ms: elapsed(),
            phases,
            cases,
        };
        let json = serde_json::to_string(&report).map_err(|e| e.to_string())?;
        std::fs::write(path, json).map_err(|e| format!("{}: {e}", path.display()))?;
    }
    Ok(success)
}

fn main() -> ExitCode {
    match options(std::env::args().skip(1)).and_then(|options| execute(&options)) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(message) => {
            eprintln!("tooling: {message}");
            ExitCode::FAILURE
        }
    }
}
