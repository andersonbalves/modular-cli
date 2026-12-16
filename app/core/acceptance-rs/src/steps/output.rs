//! What a command wrote to stdout and stderr, in human and JSON form.

use super::{Definition, Outcome, ensure, step};
use crate::world::World;
use serde_json::Value;

#[derive(Clone, Copy)]
enum Stream {
    Stdout,
    Stderr,
}

fn contains(world: &World, stream: Stream, text: &str, expected: bool) -> Outcome {
    let last = world.last()?;
    let (name, output) = match stream {
        Stream::Stdout => ("stdout", &last.stdout),
        Stream::Stderr => ("stderr", &last.stderr),
    };
    ensure(output.contains(text) == expected, || {
        let verb = if expected { "não contém" } else { "contém" };
        format!("{name} {verb} \"{text}\":\n{}", world.safe(output))
    })
}

fn json_of(world: &World) -> Result<Value, String> {
    let text = &world.last()?.stdout;
    ensure(!text.trim().is_empty(), || "o stdout está vazio".to_owned())?;
    ensure(text.trim().split('\n').count() == 1, || {
        "o stdout não é uma única linha JSON".to_owned()
    })?;
    serde_json::from_str(text).map_err(|e| format!("stdout não é JSON: {e}"))
}

fn at<'a>(value: &'a Value, path: &str) -> Option<&'a Value> {
    path.split('.')
        .try_fold(value, |current, key| match current {
            Value::Array(items) => items.get(key.parse::<usize>().ok()?),
            _ => current.get(key),
        })
}

pub fn definitions() -> Vec<Definition> {
    vec![
        step("o stdout contém {string}", |w, a, _| {
            contains(w, Stream::Stdout, &a[0], true)
        }),
        step("o stdout não contém {string}", |w, a, _| {
            contains(w, Stream::Stdout, &a[0], false)
        }),
        step("o stderr contém {string}", |w, a, _| {
            contains(w, Stream::Stderr, &a[0], true)
        }),
        step("o stderr não contém {string}", |w, a, _| {
            contains(w, Stream::Stderr, &a[0], false)
        }),
        step("o stdout está vazio", |w, _, _| {
            ensure(w.last()?.stdout.is_empty(), || {
                "stdout não está vazio".to_owned()
            })
        }),
        step("o stderr está vazio", |w, _, _| {
            let stderr = &w.last()?.stderr;
            ensure(stderr.is_empty(), || w.safe(stderr))
        }),
        step("o stdout é um único documento JSON", |w, _, _| {
            json_of(w).map(drop)
        }),
        step("o JSON tem {string} igual a {string}", |w, a, _| {
            let expected: Value = serde_json::from_str(&a[1]).map_err(|e| e.to_string())?;
            let document = json_of(w)?;
            let actual = at(&document, &a[0]);
            ensure(actual == Some(&expected), || {
                format!("{}: {actual:?}, esperado {expected}", a[0])
            })
        }),
        step("o JSON não tem {string}", |w, a, _| {
            let document = json_of(w)?;
            ensure(at(&document, &a[0]).is_none(), || {
                format!("o JSON tem {}", a[0])
            })
        }),
        step("o stdout serializado não contém {string}", |w, a, _| {
            ensure(!json_of(w)?.to_string().contains(&a[0]), || {
                format!("o JSON contém {}", a[0])
            })
        }),
    ]
}
