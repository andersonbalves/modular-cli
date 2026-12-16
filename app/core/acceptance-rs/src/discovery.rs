//! Parses PT-BR features into runnable cases, identified like Cucumber locates them.

use gherkin::tagexpr::TagOperation;
use gherkin::{Examples, Feature, GherkinEnv, Scenario, Step};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct CaseStep {
    pub text: String,
    pub docstring: Option<String>,
}

#[derive(Debug, Clone)]
pub struct Case {
    /// `<uri>:<scenario line>`, plus `:<example row line>` for outlines.
    pub id: String,
    pub tags: Vec<String>,
    pub steps: Vec<CaseStep>,
}

fn feature_files(path: &Path, found: &mut Vec<PathBuf>) -> Result<(), String> {
    if path.is_file() {
        found.push(path.to_path_buf());
        return Ok(());
    }
    let entries = std::fs::read_dir(path).map_err(|e| format!("{}: {e}", path.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?.path();
        if entry.is_dir() || entry.extension().is_some_and(|ext| ext == "feature") {
            feature_files(&entry, found)?;
        }
    }
    Ok(())
}

fn substitute(text: &str, values: &[(&str, &str)]) -> String {
    values
        .iter()
        .fold(text.to_owned(), |current, (name, value)| {
            current.replace(&format!("<{name}>"), value)
        })
}

/// Matches Cucumber: the common indentation is gone and so are the delimiter line breaks.
fn docstring_body(raw: &str) -> String {
    let body = raw.strip_prefix('\n').unwrap_or(raw);
    body.strip_suffix('\n').unwrap_or(body).to_owned()
}

fn case_step(step: &Step, values: &[(&str, &str)]) -> CaseStep {
    CaseStep {
        text: substitute(&step.value, values),
        docstring: step
            .docstring
            .as_deref()
            .map(|body| substitute(&docstring_body(body), values)),
    }
}

/// Line numbers of the rows after the header: the parser only locates the table itself.
fn row_lines(source: &[&str], examples: &Examples) -> Vec<usize> {
    let Some(table) = &examples.table else {
        return Vec::new();
    };
    source
        .iter()
        .enumerate()
        .skip(table.position.line.saturating_sub(1))
        .map(|(index, line)| (index + 1, line.trim_start()))
        .filter(|(_, line)| !line.starts_with('#') && !line.is_empty())
        .take_while(|(_, line)| line.starts_with('|'))
        .skip(1)
        .map(|(number, _)| number)
        .collect()
}

fn scenario_cases(
    uri: &str,
    source: &[&str],
    inherited: &[String],
    background: &[&Step],
    scenario: &Scenario,
) -> Vec<Case> {
    let case = |id: String, extra: &[String], values: &[(&str, &str)]| Case {
        id,
        tags: [inherited, &scenario.tags, extra].concat(),
        steps: background
            .iter()
            .map(|step| case_step(step, &[]))
            .chain(scenario.steps.iter().map(|step| case_step(step, values)))
            .collect(),
    };
    let line = scenario.position.line;
    if scenario.examples.is_empty() {
        return vec![case(format!("{uri}:{line}"), &[], &[])];
    }
    scenario
        .examples
        .iter()
        .flat_map(|examples| {
            let Some(table) = &examples.table else {
                return Vec::new();
            };
            let Some((header, rows)) = table.rows.split_first() else {
                return Vec::new();
            };
            rows.iter()
                .zip(row_lines(source, examples))
                .map(|(row, row_line)| {
                    let values: Vec<(&str, &str)> = header
                        .iter()
                        .map(String::as_str)
                        .zip(row.iter().map(String::as_str))
                        .collect();
                    case(format!("{uri}:{line}:{row_line}"), &examples.tags, &values)
                })
                .collect::<Vec<_>>()
        })
        .collect()
}

fn feature_cases(uri: &str, source: &str) -> Result<Vec<Case>, String> {
    let feature = Feature::parse(source, GherkinEnv::default())
        .map_err(|e| format!("{uri}: invalid feature: {e}"))?;
    let lines: Vec<&str> = source.lines().collect();
    let background: Vec<&Step> = feature.background.iter().flat_map(|b| &b.steps).collect();
    let direct = feature
        .scenarios
        .iter()
        .flat_map(|scenario| scenario_cases(uri, &lines, &feature.tags, &background, scenario));
    let ruled = feature.rules.iter().flat_map(|rule| {
        let tags = [feature.tags.as_slice(), &rule.tags].concat();
        let steps: Vec<&Step> = background
            .iter()
            .copied()
            .chain(rule.background.iter().flat_map(|b| &b.steps))
            .collect();
        rule.scenarios
            .iter()
            .flat_map(|scenario| scenario_cases(uri, &lines, &tags, &steps, scenario))
            .collect::<Vec<_>>()
    });
    Ok(direct.chain(ruled).collect())
}

/// Every case under `paths` (files or directories relative to `root`), in file and source order.
pub fn discover(root: &Path, paths: &[String]) -> Result<Vec<Case>, String> {
    let mut files = Vec::new();
    for path in paths {
        feature_files(&root.join(path), &mut files)?;
    }
    files.sort();
    let mut cases = Vec::new();
    for file in files {
        let uri = file
            .strip_prefix(root)
            .unwrap_or(&file)
            .to_string_lossy()
            .replace('\\', "/");
        let source = std::fs::read_to_string(&file).map_err(|e| format!("{uri}: {e}"))?;
        cases.extend(feature_cases(&uri, &source)?);
    }
    Ok(cases)
}

fn holds(expression: &TagOperation, tags: &[String]) -> bool {
    match expression {
        TagOperation::And(left, right) => holds(left, tags) && holds(right, tags),
        TagOperation::Or(left, right) => holds(left, tags) || holds(right, tags),
        TagOperation::Not(inner) => !holds(inner, tags),
        TagOperation::Tag(name) => tags
            .iter()
            .any(|tag| tag.trim_start_matches('@') == name.trim_start_matches('@')),
    }
}

/// The cases matching a Cucumber tag expression; all of them without one.
pub fn select(cases: &[Case], expression: Option<&str>) -> Result<Vec<Case>, String> {
    let Some(text) = expression else {
        return Ok(cases.to_vec());
    };
    let parsed: TagOperation = text
        .parse()
        .map_err(|e| format!("invalid tag expression: {e}"))?;
    Ok(cases
        .iter()
        .filter(|case| holds(&parsed, &case.tags))
        .cloned()
        .collect())
}
