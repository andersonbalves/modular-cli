# Bootstrap

Planned first-run and delegation pipeline for the launcher. The launcher entry is
a dependency-free JavaScript shell; the engine owns reusable installation
operations. The diagram is a planned flow and must be reconciled with the
implementation before task 3.2 is complete.

| Requirement | Evidence to add |
|---|---|
| REQ-INSTL-01 | First run, interrupted bootstrap, ignore-scripts installation |
| REQ-INSTL-02 | Active-version delegation and exit status |
| REQ-INSTL-03 | Platform shim and no system Node on PATH |
| REQ-INSTL-04 | PATH consent and noninteractive instructions |
| REQ-RT-01 | Unsupported runtime platform |

Spec: `openspec/changes/runtime-distribution/specs/cli-installation/spec.md`.
