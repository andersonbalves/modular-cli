//! REQ-RUN-01/02: PT-BR discovery must select the same cases as Cucumber.

use modular_cli_acceptance_runner::discovery::{Case, discover, select};
use modular_cli_acceptance_runner::engine::{duplicates, status_of};
use modular_cli_acceptance_runner::report::Status;
use std::path::Path;

const FEATURE: &str = "parity-fixtures/discovery/expansao.feature";

fn cases() -> Vec<Case> {
    let acceptance = Path::new(env!("CARGO_MANIFEST_DIR")).join("../acceptance");
    discover(&acceptance, &[FEATURE.to_owned()]).expect("fixtures parse")
}

fn ids(cases: &[Case]) -> Vec<String> {
    cases.iter().map(|case| case.id.clone()).collect()
}

#[test]
fn expands_outlines_by_scenario_and_example_row_location() {
    let expected: Vec<String> = ["9", "14:20", "14:21", "14:26", "28"]
        .iter()
        .map(|location| format!("{FEATURE}:{location}"))
        .collect();
    assert_eq!(ids(&cases()), expected);
}

#[test]
fn prepends_the_background_and_substitutes_placeholders() {
    let case = &cases()[2];
    let texts: Vec<&str> = case.steps.iter().map(|step| step.text.as_str()).collect();
    assert_eq!(
        texts,
        [
            "um diretório da CLI vazio",
            "executo \"--help\"",
            "o código de saída é 0"
        ]
    );
}

#[test]
fn selects_by_inherited_and_examples_tags() {
    let all = cases();
    assert_eq!(select(&all, Some("@funcionalidade")).unwrap().len(), 5);
    assert_eq!(
        select(&all, Some("@tabela and not @extra")).unwrap().len(),
        2
    );
    assert_eq!(select(&all, Some("@simples or @extra")).unwrap().len(), 2);
    assert!(select(&all, Some("@a @b")).is_err());
}

#[test]
fn reports_undefined_steps_and_skips_nothing_silently() {
    let all = cases();
    let undefined = &all[4];
    assert_eq!(
        status_of("faço algo que ninguém definiu"),
        Some(Status::Undefined)
    );
    assert_eq!(status_of("um diretório da CLI vazio"), None);
    assert_eq!(undefined.steps.len(), 3);
}

#[test]
fn names_duplicate_case_identities() {
    let mut all = cases();
    all.push(all[0].clone());
    assert_eq!(duplicates(&all), vec![all[0].id.clone()]);
}
