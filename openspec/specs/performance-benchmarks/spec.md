# performance-benchmarks Specification

## Purpose

Provides reproducible startup and acceptance measurements across equivalent environments.

## Requirements

### Requirement: REQ-PERF-01 Startup matrix
Benchmarks SHALL record revision, platform, tool versions, sample count, duration, RSS, imports and filesystem activity for version, help, headless JSON and first TUI render at 0, 20, 100 and 500 addons.

#### Scenario: Cache variants
- **WHEN** the matrix runs on isolated homes
- **THEN** cold, warm and corrupt caches are reported separately with single stale entries where applicable and failed samples visible

#### Scenario: Import regression
- **WHEN** a warm help run loads addon code or Ink
- **THEN** the run flags the existing lazy-loading violation regardless of latency

### Requirement: REQ-PERF-02 Paired suite measurements
Comparisons SHALL fix the binary, services, fixture versions, scenarios and worker count per pair, alternate execution order and separate clean build, setup, execution and teardown from overall wall time.

#### Scenario: Repeated samples
- **WHEN** both executors complete repeated serial and matched parallel runs
- **THEN** the report includes raw timings, median, p95 with at least 20 samples, peak RSS, flakes, omissions and clean CI total separately from warm runs

#### Scenario: Invalid comparison
- **WHEN** services fail, environments differ or scenario parity fails
- **THEN** the report marks the comparison invalid and retains the cause without recommending a winner
