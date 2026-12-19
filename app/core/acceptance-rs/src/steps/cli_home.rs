//! The CLI home: creating it, seeding files and checking what was left on disk.

use super::{Definition, Outcome, ensure, step};
use crate::world::World;
use std::fs;
use std::os::unix::fs::PermissionsExt;

fn read(world: &World, relative: &str) -> Result<String, String> {
    let path = world.cli_home()?.join(relative);
    fs::read_to_string(path).map_err(|e| format!("{relative}: {e}"))
}

fn write(world: &World, relative: &str, content: &str) -> Outcome {
    let target = world.cli_home()?.join(relative);
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(target, content).map_err(|e| format!("{relative}: {e}"))
}

fn chmod(path: &std::path::Path, mode: u32) -> Outcome {
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).map_err(|e| e.to_string())
}

fn exists(world: &World, relative: &str, expected: bool) -> Outcome {
    let found = world.cli_home()?.join(relative).exists();
    ensure(found == expected, || {
        let problem = if expected {
            "não existe"
        } else {
            "ainda existe"
        };
        format!("O arquivo {relative} {problem} na CLI.")
    })
}

fn holds(world: &World, relative: &str, text: &str, expected: bool) -> Outcome {
    ensure(read(world, relative)?.contains(text) == expected, || {
        let verb = if expected { "não contém" } else { "contém" };
        format!("{relative} {verb} \"{text}\"")
    })
}

fn names(world: &World, relative: &str) -> Result<Vec<String>, String> {
    let directory = world.cli_home()?.join(relative);
    let entries = fs::read_dir(directory).map_err(|e| format!("{relative}: {e}"))?;
    Ok(entries
        .filter_map(Result::ok)
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect())
}

/// Every entry with its modification time and content, so any write shows.
fn photograph(directory: &std::path::Path, lines: &mut Vec<String>) -> Outcome {
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
        let modified = if meta.is_symlink() {
            None
        } else {
            meta.modified().ok()
        };
        let content = if meta.is_file() {
            fs::read(&path).map_err(|e| e.to_string())?
        } else {
            Vec::new()
        };
        lines.push(format!("{}|{modified:?}|{content:?}", path.display()));
        if meta.is_dir() {
            photograph(&path, lines)?;
        }
    }
    Ok(())
}

fn picture(world: &World) -> Result<Vec<String>, String> {
    let mut lines = Vec::new();
    photograph(world.cli_home()?, &mut lines)?;
    lines.sort();
    Ok(lines)
}

pub fn definitions() -> Vec<Definition> {
    vec![
        step(
            "um diretório da CLI com os addons de fixture instalados",
            |w, _, _| w.make_home(true),
        ),
        step("um diretório da CLI vazio", |w, _, _| w.make_home(false)),
        step("um diretório da CLI inexistente", |w, _, _| {
            w.use_absent_home()
        }),
        step("o diretório da CLI continua inexistente", |w, _, _| {
            let found = w.cli_home()?.exists();
            ensure(!found, || "o diretório da CLI foi criado".to_owned())
        }),
        step("um retrato do diretório da CLI", |w, _, _| {
            w.picture = Some(picture(w)?);
            Ok(())
        }),
        step(
            "o diretório da CLI continua igual ao retrato",
            |w, _, _| {
                let now = picture(w)?;
                ensure(w.picture.as_ref() == Some(&now), || {
                    "o diretório da CLI mudou".to_owned()
                })
            },
        ),
        step(
            "a variável de ambiente {string} com o valor {string}",
            |w, a, _| {
                w.env.insert(a[0].clone(), a[1].clone());
                Ok(())
            },
        ),
        step(
            "o arquivo {string} do diretório da CLI com o conteúdo:",
            |w, a, doc| write(w, &a[0], doc.ok_or("o passo exige um texto")?),
        ),
        step(
            "o diretório {string} da CLI é um addon em desenvolvimento",
            |w, a, _| {
                let directory = w.cli_home()?.join(&a[0]);
                w.env.insert(
                    "MODULAR_CLI_DEV_ADDONS".to_owned(),
                    directory.to_string_lossy().into_owned(),
                );
                Ok(())
            },
        ),
        step(
            "o addon de exemplo {string} é um addon em desenvolvimento",
            |w, a, _| {
                let directory = w.core.join("../addons-examples/packages").join(&a[0]);
                w.env.insert(
                    "MODULAR_CLI_DEV_ADDONS".to_owned(),
                    directory.to_string_lossy().into_owned(),
                );
                Ok(())
            },
        ),
        step(
            "o arquivo {string} do diretório da CLI com permissão {string}",
            |w, a, _| {
                let mode = u32::from_str_radix(&a[1], 8).map_err(|e| e.to_string())?;
                chmod(&w.cli_home()?.join(&a[0]), mode)
            },
        ),
        step("o diretório da CLI não é gravável", |w, _, _| {
            chmod(w.cli_home()?, 0o500)
        }),
        step(
            "o arquivo {string} da CLI com o conteúdo {string}",
            |w, a, _| write(w, &a[0], &a[1]),
        ),
        step("o arquivo {string} existe na CLI", |w, a, _| {
            exists(w, &a[0], true)
        }),
        step("o arquivo {string} não existe na CLI", |w, a, _| {
            exists(w, &a[0], false)
        }),
        step("o arquivo {string} da CLI contém {string}", |w, a, _| {
            holds(w, &a[0], &a[1], true)
        }),
        step(
            "o arquivo {string} do diretório da CLI existe",
            |w, a, _| exists(w, &a[0], true),
        ),
        step(
            "o arquivo {string} do diretório da CLI não existe",
            |w, a, _| exists(w, &a[0], false),
        ),
        step(
            "o arquivo {string} do diretório da CLI é um JSON válido",
            |w, a, _| {
                serde_json::from_str::<serde_json::Value>(&read(w, &a[0])?)
                    .map(drop)
                    .map_err(|e| format!("{}: {e}", a[0]))
            },
        ),
        step(
            "o arquivo {string} do diretório da CLI contém {string}",
            |w, a, _| holds(w, &a[0], &a[1], true),
        ),
        step(
            "o arquivo {string} do diretório da CLI não contém {string}",
            |w, a, _| holds(w, &a[0], &a[1], false),
        ),
        step(
            "o diretório {string} da CLI não tem arquivos temporários",
            |w, a, _| {
                let temporary: Vec<String> = names(w, &a[0])?
                    .into_iter()
                    .filter(|name| name.starts_with(".tmp-"))
                    .collect();
                ensure(temporary.is_empty(), || {
                    format!("temporários: {temporary:?}")
                })
            },
        ),
        step(
            "o diretório {string} da CLI não tem arquivos",
            |w, a, _| {
                let found = names(w, &a[0]).unwrap_or_default();
                ensure(found.is_empty(), || format!("{}: {found:?}", a[0]))
            },
        ),
    ]
}
