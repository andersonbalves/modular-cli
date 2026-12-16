//! The report shape both executors are reduced to (see `bench/domain/suite-report.ts`).

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Passed,
    Failed,
    Skipped,
    Undefined,
    Ambiguous,
}

#[derive(Debug, Clone, Serialize)]
pub struct StepResult {
    pub text: String,
    pub status: Status,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Exit {
    pub code: Option<i32>,
    pub signal: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CaseResult {
    pub id: String,
    pub status: Status,
    pub steps: Vec<StepResult>,
    pub exits: Vec<Exit>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Interval {
    pub phase: &'static str,
    pub worker: String,
    pub start_ms: f64,
    pub end_ms: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuiteReport {
    pub runner: &'static str,
    pub workers: usize,
    pub success: bool,
    pub total_ms: f64,
    pub phases: Vec<Interval>,
    pub cases: Vec<CaseResult>,
}
