//! Runs cases on worker threads with the same step semantics and serialization rule as Cucumber.

use crate::discovery::Case;
use crate::report::{CaseResult, Interval, Status, StepResult};
use crate::steps::{Definition, arguments, definitions};
use crate::world::World;
use std::collections::{BTreeSet, HashSet};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::{Condvar, Mutex};
use std::time::Instant;

/// Scenarios with this step reset the shared Devin stub, so only one of them runs at a time.
pub const SERIAL_STEP: &str = "o registro de requisições do stub Devin está vazio";

enum Found<'a> {
    One(&'a Definition, Vec<String>),
    None,
    Several,
}

fn find<'a>(all: &'a [Definition], text: &str) -> Found<'a> {
    let mut matches = all.iter().filter_map(|definition| {
        arguments(&definition.pattern, text).map(|found| (definition, found))
    });
    match (matches.next(), matches.next()) {
        (Some((definition, arguments)), None) => Found::One(definition, arguments),
        (None, _) => Found::None,
        _ => Found::Several,
    }
}

/// Why a step text cannot run; `None` when exactly one definition matches it.
pub fn status_of(text: &str) -> Option<Status> {
    match find(&definitions(), text) {
        Found::One(..) => None,
        Found::None => Some(Status::Undefined),
        Found::Several => Some(Status::Ambiguous),
    }
}

/// Case identities that appear more than once.
pub fn duplicates(cases: &[Case]) -> Vec<String> {
    let mut seen = HashSet::new();
    let repeated: BTreeSet<String> = cases
        .iter()
        .filter(|case| !seen.insert(case.id.as_str()))
        .map(|case| case.id.clone())
        .collect();
    repeated.into_iter().collect()
}

fn run_case(
    all: &[Definition],
    case: &Case,
    core: &Path,
    template: &Path,
    worker: usize,
    origin: Instant,
) -> (CaseResult, [Interval; 2]) {
    let elapsed = || origin.elapsed().as_secs_f64() * 1000.0;
    let started = elapsed();
    let mut world = World::new(core, template);
    let mut failed = false;
    let steps: Vec<StepResult> = case
        .steps
        .iter()
        .map(|step| {
            let (status, message) = match find(all, &step.text) {
                Found::None => (Status::Undefined, None),
                Found::Several => (Status::Ambiguous, None),
                Found::One(..) if failed => (Status::Skipped, None),
                Found::One(definition, arguments) => {
                    world.begin_step(definition.timeout);
                    let outcome = catch_unwind(AssertUnwindSafe(|| {
                        (definition.run)(&mut world, &arguments, step.docstring.as_deref())
                    }))
                    .unwrap_or_else(|_| Err("the step panicked".to_owned()));
                    match outcome {
                        Ok(()) => (Status::Passed, None),
                        Err(message) => (Status::Failed, Some(world.safe(&message))),
                    }
                }
            };
            failed |= status != Status::Passed;
            StepResult {
                text: step.text.clone(),
                status,
                message,
            }
        })
        .collect();
    let cleaning = elapsed();
    let (exits, cleanup_error) = world.dispose();
    let ended = elapsed();
    if let Some(error) = &cleanup_error {
        println!("{}: cleanup failed: {error}", case.id);
    }
    let status = steps
        .iter()
        .map(|step| step.status)
        .find(|status| !matches!(status, Status::Passed | Status::Skipped))
        .or(cleanup_error.map(|_| Status::Failed))
        .unwrap_or(Status::Passed);
    let interval = |phase, start_ms, end_ms| Interval {
        phase,
        worker: worker.to_string(),
        start_ms,
        end_ms,
    };
    (
        CaseResult {
            id: case.id.clone(),
            status,
            steps,
            exits,
        },
        [
            interval("scenario", started, cleaning),
            interval("cleanup", cleaning, ended),
        ],
    )
}

struct Queue {
    pending: Vec<usize>,
    serial_running: bool,
}

/// Runs `cases` on `workers` threads; results keep the order of the input.
pub fn run(
    cases: &[Case],
    workers: usize,
    core: &Path,
    template: &Path,
    origin: Instant,
) -> (Vec<CaseResult>, Vec<Interval>) {
    let all = definitions();
    let is_serial = |index: usize| cases[index].steps.iter().any(|s| s.text == SERIAL_STEP);
    let queue = Mutex::new(Queue {
        pending: (0..cases.len()).collect(),
        serial_running: false,
    });
    let released = Condvar::new();
    let results = Mutex::new(Vec::new());
    std::thread::scope(|scope| {
        for worker in 0..workers {
            let (all, queue, released, results) = (&all, &queue, &released, &results);
            let is_serial = &is_serial;
            scope.spawn(move || {
                loop {
                    let mut state = queue.lock().expect("queue lock");
                    let index = loop {
                        if state.pending.is_empty() {
                            return;
                        }
                        let position = state
                            .pending
                            .iter()
                            .position(|&index| !state.serial_running || !is_serial(index));
                        match position {
                            Some(position) => break state.pending.remove(position),
                            None => state = released.wait(state).expect("queue lock"),
                        }
                    };
                    let serial = is_serial(index);
                    state.serial_running |= serial;
                    drop(state);
                    let outcome = run_case(all, &cases[index], core, template, worker, origin);
                    results.lock().expect("results lock").push((index, outcome));
                    if serial {
                        queue.lock().expect("queue lock").serial_running = false;
                    }
                    released.notify_all();
                }
            });
        }
    });
    let mut ordered = results.into_inner().expect("results lock");
    ordered.sort_by_key(|(index, _)| *index);
    let mut intervals = Vec::new();
    let cases = ordered
        .into_iter()
        .map(|(_, (case, own))| {
            intervals.extend(own);
            case
        })
        .collect();
    (cases, intervals)
}
