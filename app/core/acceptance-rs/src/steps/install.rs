//! A global installation from the local registry, and the CLI's own versions.

use super::{Definition, Outcome, ensure, step, timed};
use crate::harness::{self, REGISTRY, split_arguments};
use crate::world::World;

fn temporary(prefix: &str) -> Result<tempfile::TempDir, String> {
    tempfile::Builder::new()
        .prefix(prefix)
        .tempdir()
        .map_err(|e| e.to_string())
}

/// Installs `@modular-cli/cli@dev` from the local registry, as a user does with `npm i -g`.
fn install_globally(world: &mut World) -> Outcome {
    let prefix = temporary("modular-cli-install-")?;
    let root = prefix.path().to_string_lossy().into_owned();
    world.install_prefix = Some(prefix);
    let npmrc = harness::npmrc(&world.core);
    let args = [
        "--userconfig",
        &npmrc,
        "install",
        "-g",
        "--prefix",
        &root,
        "--ignore-scripts",
        "--registry",
        REGISTRY,
        "@modular-cli/cli@dev",
    ]
    .map(str::to_owned);
    let installation = world.start("npm", &args)?.finished(world.deadline())?;
    ensure(installation.exit.code == Some(0), || {
        format!(
            "npm install falhou ({:?}):\n{}",
            installation.exit.code,
            world.safe(&installation.stderr)
        )
    })?;
    world.installed_bin = Some(format!("{root}/bin/modular-cli"));
    world.use_home(temporary("modular-cli-home-")?);
    // The installed CLI reads the registry the same way `npm` does for the user.
    world
        .env
        .insert("npm_config_registry".to_owned(), REGISTRY.to_owned());
    Ok(())
}

fn run_installed(world: &mut World, line: &str) -> Outcome {
    let bin = world
        .installed_bin
        .clone()
        .ok_or("Instale a CLI antes de executá-la.")?;
    let expanded = line.replace("{cliHome}", &world.cli_home()?.to_string_lossy());
    let running = world.start(&bin, &split_arguments(&expanded))?;
    world.result = Some(running.finished(world.deadline())?);
    Ok(())
}

fn current_version(world: &World) -> Result<String, String> {
    let file = world.cli_home()?.join("versions/current");
    std::fs::read_to_string(file)
        .map(|text| text.trim().to_owned())
        .map_err(|e| e.to_string())
}

pub fn definitions() -> Vec<Definition> {
    vec![
        timed(
            "uma instalação global da CLI publicada no registro local",
            300,
            |w, _, _| install_globally(w),
        ),
        timed("executo a CLI instalada com {string}", 300, |w, a, _| {
            run_installed(w, &a[0])
        }),
        step("registro a versão ativa da CLI", |w, _, _| {
            w.installed_version = Some(current_version(w)?);
            Ok(())
        }),
        step(
            "a versão ativa da CLI continua sendo a registrada",
            |w, _, _| {
                let current = current_version(w)?;
                ensure(Some(&current) == w.installed_version.as_ref(), || {
                    format!(
                        "A versão ativa mudou de {:?} para {current}.",
                        w.installed_version
                    )
                })
            },
        ),
    ]
}
