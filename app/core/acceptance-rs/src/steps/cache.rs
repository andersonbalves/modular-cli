//! The manifest cache of the discovery stage.

use super::{Definition, Outcome, ensure, step};
use crate::world::World;
use regex::{NoExpand, Regex};

fn edit(world: &World, change: impl FnOnce(String) -> String) -> Outcome {
    let file = world.cli_home()?.join("addons/manifest-cache.json");
    let text = std::fs::read_to_string(&file).map_err(|e| e.to_string())?;
    std::fs::write(file, change(text)).map_err(|e| e.to_string())
}

fn build(world: &mut World) -> Outcome {
    let running = world.start_cli(&["--version".to_owned()])?;
    let first = running.finished(world.deadline())?;
    ensure(first.exit.code == Some(0), || {
        format!("a primeira execução falhou:\n{}", world.safe(&first.stderr))
    })
}

fn last_word(text: &str) -> &str {
    text.split(' ').next_back().unwrap_or(text)
}

pub fn definitions() -> Vec<Definition> {
    vec![
        step("o cache de manifestos já foi construído", |w, _, _| {
            build(w)
        }),
        step(
            "o cache de manifestos anuncia {string} no lugar de {string}",
            |w, a, _| {
                let (announced, real) = (last_word(&a[0]), last_word(&a[1]));
                edit(w, |text| {
                    text.replace(&format!("\"{real}\""), &format!("\"{announced}\""))
                })
            },
        ),
        step(
            "o cache de manifestos foi gravado por outra versão da CLI",
            |w, _, _| {
                let version = Regex::new(r#""cliVersion": ?"[^"]*""#).map_err(|e| e.to_string())?;
                edit(w, |text| {
                    version
                        .replace(&text, NoExpand(r#""cliVersion":"0.0.1""#))
                        .into_owned()
                })
            },
        ),
    ]
}
