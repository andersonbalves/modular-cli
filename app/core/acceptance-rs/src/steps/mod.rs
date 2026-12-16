//! Step definitions, grouped by the same business vocabulary as `acceptance/steps`.
//! Patterns are the literal Cucumber expressions of the TypeScript steps.

mod addons;
mod auth;
mod cache;
mod cli_home;
mod command;
mod install;
mod output;
mod telemetry;

use crate::world::World;
use regex::Regex;
use std::time::Duration;

/// Cucumber's default step timeout.
pub const DEFAULT_TIMEOUT: Duration = Duration::from_secs(5);

pub type Outcome = Result<(), String>;
type Run = fn(&mut World, &[String], Option<&str>) -> Outcome;

pub struct Definition {
    pub pattern: Regex,
    pub timeout: Duration,
    pub run: Run,
}

/// Compiles the subset of Cucumber expressions the features use: `{string}` and `{int}`.
fn expression(text: &str) -> Regex {
    let body = regex::escape(text)
        .replace(
            r"\{string\}",
            r#"(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')"#,
        )
        .replace(r"\{int\}", r"(-?\d+)");
    Regex::new(&format!("^{body}$")).expect("static expression")
}

/// The parameters of a step text, or `None` when the expression does not match it.
pub fn arguments(pattern: &Regex, text: &str) -> Option<Vec<String>> {
    pattern.captures(text).map(|captures| {
        captures
            .iter()
            .skip(1)
            .flatten()
            .map(|group| group.as_str().replace("\\\"", "\"").replace("\\'", "'"))
            .collect()
    })
}

pub fn step(text: &str, run: Run) -> Definition {
    timed(text, DEFAULT_TIMEOUT.as_secs(), run)
}

pub fn timed(text: &str, seconds: u64, run: Run) -> Definition {
    Definition {
        pattern: expression(text),
        timeout: Duration::from_secs(seconds),
        run,
    }
}

pub fn definitions() -> Vec<Definition> {
    [
        addons::definitions(),
        auth::definitions(),
        cache::definitions(),
        cli_home::definitions(),
        command::definitions(),
        install::definitions(),
        output::definitions(),
        telemetry::definitions(),
    ]
    .into_iter()
    .flatten()
    .collect()
}

pub fn ensure(condition: bool, message: impl FnOnce() -> String) -> Outcome {
    if condition { Ok(()) } else { Err(message()) }
}

pub fn number(text: &str) -> Result<i32, String> {
    text.parse().map_err(|e| format!("{text}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn string_parameters_keep_escaped_quotes_like_cucumber() {
        let pattern = expression("o JSON tem {string} igual a {string}");
        let text = r#"o JSON tem "error.code" igual a "\"CANCELLED\"""#;
        assert_eq!(
            arguments(&pattern, text),
            Some(vec!["error.code".to_owned(), "\"CANCELLED\"".to_owned()])
        );
    }
}
