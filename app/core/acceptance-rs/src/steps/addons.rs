//! Installed addons: lifecycle script markers and staged generations.

use super::{Definition, ensure, step};

pub fn definitions() -> Vec<Definition> {
    vec![
        step(
            "o marcador de script {string} apontando para {string} no diretório da CLI",
            |w, a, _| {
                let target = w.cli_home()?.join(&a[1]).to_string_lossy().into_owned();
                w.env.insert(a[0].clone(), target);
                Ok(())
            },
        ),
        step("não há geração de addons em preparação", |w, _, _| {
            let directory = w.cli_home()?.join("addons/generations");
            let staged: Vec<String> = std::fs::read_dir(directory)
                .map_err(|e| e.to_string())?
                .filter_map(Result::ok)
                .map(|entry| entry.file_name().to_string_lossy().into_owned())
                .filter(|name| name.ends_with(".tmp"))
                .collect();
            ensure(staged.is_empty(), || format!("em preparação: {staged:?}"))
        }),
    ]
}
