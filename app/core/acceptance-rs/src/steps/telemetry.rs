//! Telemetry: debug records, the emulated collectors, the Devin stub and a third-party server.

use super::{Definition, Outcome, ensure, step};
use crate::harness::http;
use crate::world::{LocalServer, World};
use regex::Regex;
use serde_json::Value;
use std::collections::BTreeSet;
use std::sync::Arc;
use std::time::{Duration, Instant};

const GATEWAY: &str = "http://localhost:44318";
const STUB: &str = "http://localhost:48086";
/// Longer than the default step timeout, which is what bounds these waits in both runners.
const WAIT: Duration = Duration::from_secs(30);

struct Collected {
    spans: Vec<Value>,
    resources: Vec<Vec<Value>>,
    logs: Vec<Value>,
    raw: String,
}

fn lines(text: &str) -> Vec<Value> {
    text.lines()
        .filter_map(|line| serde_json::from_str(line).ok())
        .collect()
}

fn items<'a>(value: &'a Value, key: &str) -> &'a [Value] {
    value[key].as_array().map_or(&[], Vec::as_slice)
}

fn collected(world: &World) -> Collected {
    let directory = world.core.join("../../server/.data/otel");
    let read = |name: &str| std::fs::read_to_string(directory.join(name)).unwrap_or_default();
    let (traces, logs_text) = (read("traces.json"), read("logs.json"));
    let mut spans = Vec::new();
    let mut resources = Vec::new();
    for document in lines(&traces) {
        for resource in items(&document, "resourceSpans") {
            resources.push(items(&resource["resource"], "attributes").to_vec());
            for scope in items(resource, "scopeSpans") {
                spans.extend(items(scope, "spans").iter().cloned());
            }
        }
    }
    let mut logs = Vec::new();
    for document in lines(&logs_text) {
        for resource in items(&document, "resourceLogs") {
            for scope in items(resource, "scopeLogs") {
                logs.extend(items(scope, "logRecords").iter().cloned());
            }
        }
    }
    Collected {
        spans,
        resources,
        logs,
        raw: format!("{traces}\n{logs_text}"),
    }
}

fn wait_for<T>(
    world: &World,
    description: &str,
    mut probe: impl FnMut() -> Option<T>,
) -> Result<T, String> {
    let deadline = world.deadline().min(Instant::now() + WAIT);
    loop {
        if let Some(found) = probe() {
            return Ok(found);
        }
        ensure(Instant::now() < deadline, || {
            format!("Tempo esgotado esperando: {description}.")
        })?;
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// The records `--debug-telemetry` printed to stderr, one JSON object per line.
fn debug_records(world: &World) -> Result<Vec<Value>, String> {
    Ok(lines(&world.last()?.stderr)
        .into_iter()
        .filter(|record| record["t"].is_string())
        .collect())
}

fn text_of(value: &Value) -> String {
    value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_owned)
}

fn trace_id(world: &World) -> Result<String, String> {
    world.trace_id.clone().ok_or_else(|| {
        "Nenhum trace id: use o passo \"o stderr contém registros de telemetria de um único trace\"."
            .to_owned()
    })
}

fn single_trace(world: &mut World) -> Outcome {
    let records = debug_records(world)?;
    let traces: BTreeSet<String> = records
        .iter()
        .filter(|record| record["t"] == "span")
        .map(|span| text_of(&span["traceId"]))
        .collect();
    ensure(!traces.is_empty(), || {
        "Nenhum registro de span no stderr".to_owned()
    })?;
    ensure(traces.len() == 1, || {
        format!("Mais de um trace no stderr: {traces:?}")
    })?;
    world.trace_id = traces.into_iter().next();
    Ok(())
}

fn record_of_type(world: &World, kind: &str, expected: bool) -> Outcome {
    let found = debug_records(world)?.iter().any(|r| r["t"] == kind);
    let stderr = &world.last()?.stderr;
    ensure(found == expected, || {
        format!(
            "registros \"{kind}\" inesperados no stderr:\n{}",
            world.safe(stderr)
        )
    })
}

fn audit_record(world: &mut World, name: &str) -> Outcome {
    let records = debug_records(world)?;
    let found = records
        .iter()
        .any(|r| r["t"] == "audit" && r["name"] == name);
    ensure(found, || {
        format!("Nenhum evento de auditoria \"{name}\" no stderr")
    })?;
    if world.trace_id.is_none() {
        world.trace_id = records
            .iter()
            .find(|r| r["t"] == "audit")
            .map(|r| text_of(&r["traceId"]));
    }
    Ok(())
}

fn own_spans(world: &World, id: &str) -> Vec<Value> {
    collected(world)
        .spans
        .into_iter()
        .filter(|span| span["traceId"] == id)
        .collect()
}

fn span_arrives(world: &World, description: &str, matches: impl Fn(&[Value]) -> bool) -> Outcome {
    let id = trace_id(world)?;
    wait_for(world, description, || {
        matches(&own_spans(world, &id)).then_some(())
    })
}

fn resource_has(world: &World, key: &str, value: &str) -> Outcome {
    let id = trace_id(world)?;
    let data = wait_for(world, "o trace", || {
        let current = collected(world);
        current
            .spans
            .iter()
            .any(|span| span["traceId"] == id.as_str())
            .then_some(current)
    })?;
    let found = data.resources.iter().any(|attributes| {
        attributes
            .iter()
            .any(|item| item["key"] == key && item["value"]["stringValue"] == value)
    });
    ensure(found, || format!("Nenhum recurso com {key}={value}."))
}

fn log_arrives(world: &World, description: &str, matches: impl Fn(&Value) -> bool) -> Outcome {
    let id = trace_id(world)?;
    wait_for(world, description, || {
        collected(world)
            .logs
            .iter()
            .any(|log| log["traceId"] == id.as_str() && matches(log))
            .then_some(())
    })
}

fn stub_got_traceparent(world: &World) -> Outcome {
    let id = trace_id(world)?;
    let received = wait_for(world, "a requisição no stub Devin", || {
        let body = http()
            .get(format!("{STUB}/_requests"))
            .call()
            .ok()?
            .body_mut()
            .read_to_string()
            .ok()?;
        let requests: Vec<Value> = serde_json::from_str(&body).ok()?;
        (!requests.is_empty()).then_some(requests)
    })?;
    let pattern = Regex::new(&format!("^00-{}-[0-9a-f]{{16}}-01$", regex::escape(&id)))
        .map_err(|e| e.to_string())?;
    let found = received
        .iter()
        .any(|r| pattern.is_match(r["traceparent"].as_str().unwrap_or_default()));
    ensure(found, || {
        format!("Nenhum traceparent do trace {id}: {received:?}")
    })
}

fn third_party(world: &mut World) -> Outcome {
    let requests = Arc::clone(&world.third_party_requests);
    let server = LocalServer::start(move |request, _| {
        let headers = request
            .headers()
            .iter()
            .map(|h| (h.field.to_string().to_lowercase(), h.value.to_string()))
            .collect();
        requests.lock().expect("requests lock").push(headers);
        let _ = request.respond(tiny_http::Response::from_string("ok"));
    })?;
    world.third_party = Some(server);
    Ok(())
}

pub fn definitions() -> Vec<Definition> {
    vec![
        step("que os coletores de telemetria estão no ar", |_, _, _| {
            let response = http()
                .post(format!("{GATEWAY}/v1/traces"))
                .header("content-type", "application/json")
                .send("{}");
            ensure(response.is_ok_and(|r| r.status().is_success()), || {
                format!("O coletor não responde em {GATEWAY}. Suba com \"task otel:up\".")
            })
        }),
        step(
            "o registro de requisições do stub Devin está vazio",
            |_, _, _| {
                let response = http().delete(format!("{STUB}/_requests")).call();
                ensure(response.is_ok_and(|r| r.status().as_u16() == 204), || {
                    "O stub Devin não responde ou é antigo.".to_owned()
                })
            },
        ),
        step("um servidor HTTP de terceiros local", |w, _, _| {
            third_party(w)
        }),
        step(
            "o stderr contém registros de telemetria de um único trace",
            |w, _, _| single_trace(w),
        ),
        step(
            "o stderr contém um registro de telemetria do tipo {string}",
            |w, a, _| record_of_type(w, &a[0], true),
        ),
        step(
            "o stderr não contém registros de telemetria do tipo {string}",
            |w, a, _| record_of_type(w, &a[0], false),
        ),
        step(
            "o stderr contém um registro de auditoria {string}",
            |w, a, _| audit_record(w, &a[0]),
        ),
        step("o coletor Datadog emulado recebe esse trace", |w, _, _| {
            span_arrives(w, "o trace no coletor", |spans| !spans.is_empty())
        }),
        step("o trace exportado contém o span {string}", |w, a, _| {
            span_arrives(w, &a[0], |spans| {
                spans.iter().any(|s| s["name"] == a[0].as_str())
            })
        }),
        step(
            "o trace exportado contém o span {string} filho do span {string}",
            |w, a, _| {
                span_arrives(w, &a[0], |spans| {
                    spans
                        .iter()
                        .find(|s| s["name"] == a[1].as_str())
                        .is_some_and(|parent| {
                            spans.iter().any(|s| {
                                s["name"] == a[0].as_str() && s["parentSpanId"] == parent["spanId"]
                            })
                        })
                })
            },
        ),
        step(
            "o trace exportado contém um span de cliente HTTP",
            |w, _, _| {
                span_arrives(w, "um span de cliente", |spans| {
                    spans.iter().any(|s| s["kind"] == 3)
                })
            },
        ),
        step(
            "o recurso exportado tem {string} igual a {string}",
            |w, a, _| resource_has(w, &a[0], &a[1]),
        ),
        step(
            "o coletor Datadog emulado recebe o log {string} do trace",
            |w, a, _| {
                log_arrives(w, &a[0], |log| {
                    log["body"]["stringValue"]
                        .as_str()
                        .unwrap_or_default()
                        .contains(&a[0])
                })
            },
        ),
        step(
            "o coletor Datadog emulado recebe o evento de auditoria {string} do trace",
            |w, a, _| {
                log_arrives(w, &a[0], |log| {
                    log["body"]["stringValue"] == a[0].as_str()
                        && items(log, "attributes").iter().any(|item| {
                            item["key"] == "audit" && item["value"]["boolValue"] == true
                        })
                })
            },
        ),
        step(
            "nada do coletor Datadog emulado contém {string}",
            |w, a, _| {
                // The trace must have arrived, otherwise "nothing contains the text" proves nothing.
                log_arrives(w, "os logs do trace", |_| true)?;
                ensure(!collected(w).raw.contains(&a[0]), || {
                    format!("O coletor recebeu \"{}\".", a[0])
                })
            },
        ),
        step(
            "o stub Devin recebeu o traceparent do trace exportado",
            |w, _, _| stub_got_traceparent(w),
        ),
        step(
            "o servidor de terceiros recebeu uma requisição",
            |w, _, _| {
                let count = w.third_party_requests.lock().expect("requests lock").len();
                ensure(count == 1, || format!("{count} requisições"))
            },
        ),
        step(
            "o servidor de terceiros não recebeu o cabeçalho {string}",
            |w, a, _| {
                let requests = w.third_party_requests.lock().expect("requests lock");
                ensure(!requests.is_empty(), || {
                    "O servidor de terceiros não recebeu requisições.".to_owned()
                })?;
                let header = a[0].to_lowercase();
                ensure(
                    requests.iter().flatten().all(|(name, _)| *name != header),
                    || format!("O servidor recebeu {}.", a[0]),
                )
            },
        ),
    ]
}
