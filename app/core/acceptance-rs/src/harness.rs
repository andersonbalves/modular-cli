//! Fixture publication, CLI homes and redaction, mirroring `acceptance/steps/support`.

use regex::Regex;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::LazyLock;
use std::time::Duration;

pub const REGISTRY: &str = "http://localhost:48873/";

pub fn acceptance_dir(core: &Path) -> PathBuf {
    core.join("acceptance")
}

pub fn entry(core: &Path) -> String {
    acceptance_dir(core)
        .join("support/modular-cli-test.mjs")
        .to_string_lossy()
        .into_owned()
}

pub fn npmrc(core: &Path) -> String {
    core.join(".npmrc").to_string_lossy().into_owned()
}

/// An HTTP client that returns every status, so callers judge it themselves.
pub fn http() -> ureq::Agent {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(30)))
        .build()
        .into()
}

fn npm(core: &Path, args: &[&str], cwd: &Path) -> Result<(), String> {
    let output = Command::new("npm")
        .args(["--userconfig", &npmrc(core), "--registry", REGISTRY])
        .args(args)
        .current_dir(cwd)
        .output()
        .map_err(|e| format!("npm: {e}"))?;
    if output.status.success() {
        return Ok(());
    }
    Err(format!(
        "npm {}: {}",
        args.join(" "),
        excerpt(&String::from_utf8_lossy(&output.stderr), &[])
    ))
}

fn packages(dir: &Path) -> Result<Vec<String>, String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .map_err(|e| format!("{}: {e}", dir.display()))?
        .filter_map(Result::ok)
        .filter(|entry| entry.path().is_dir())
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    Ok(names)
}

fn publish(core: &Path, dir: &Path, name: &str) -> Result<(), String> {
    let package = format!("@modular-cli/fixture-{name}");
    let _ = npm(core, &["unpublish", &package, "--force"], dir);
    npm(core, &["publish", "--ignore-scripts"], &dir.join(name))
}

/// Publishes the fixture addons and installs them into a template CLI home (design D10).
pub fn build_template(core: &Path) -> Result<tempfile::TempDir, String> {
    let response = http().get(format!("{REGISTRY}-/ping")).call();
    if !response.is_ok_and(|r| r.status().is_success()) {
        return Err(format!(
            "Verdaccio does not answer at {REGISTRY}. Start it with \"task registry:up\"."
        ));
    }
    let fixtures = acceptance_dir(core).join("fixtures/addons");
    let lifecycle = acceptance_dir(core).join("fixtures/lifecycle");
    let names = packages(&fixtures)?;
    for name in &names {
        publish(core, &fixtures, name)?;
    }
    for name in packages(&lifecycle)? {
        publish(core, &lifecycle, &name)?;
    }
    let home = tempfile::Builder::new()
        .prefix("modular-cli-acceptance-template-")
        .tempdir()
        .map_err(|e| e.to_string())?;
    let generation = home.path().join("addons/generations/1");
    std::fs::create_dir_all(&generation).map_err(|e| e.to_string())?;
    let dependencies: serde_json::Map<String, serde_json::Value> = names
        .iter()
        .map(|name| (format!("@modular-cli/fixture-{name}"), "1.0.0".into()))
        .collect();
    let manifest = serde_json::json!({
        "name": "modular-cli-addon-home",
        "private": true,
        "dependencies": dependencies,
    });
    std::fs::write(generation.join("package.json"), manifest.to_string())
        .map_err(|e| e.to_string())?;
    npm(
        core,
        &["install", "--ignore-scripts", "--no-audit", "--no-fund"],
        &generation,
    )?;
    std::fs::write(home.path().join("addons/current"), "1\n").map_err(|e| e.to_string())?;
    Ok(home)
}

/// Copies a tree keeping symlinks as they are.
pub fn copy_tree(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        let kind = entry.file_type()?;
        if kind.is_symlink() {
            std::os::unix::fs::symlink(std::fs::read_link(entry.path())?, target)?;
        } else if kind.is_dir() {
            copy_tree(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

/// Splits `a "b c" d` into arguments; enough for the feature files.
pub fn split_arguments(line: &str) -> Vec<String> {
    static WORD: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#""([^"]*)"|(\S+)"#).expect("static pattern"));
    WORD.captures_iter(line)
        .filter_map(|c| c.get(1).or_else(|| c.get(2)))
        .map(|m| m.as_str().to_owned())
        .collect()
}

const HIDDEN: &str = "[redigido]";
const EXCERPT_LIMIT: usize = 2000;
const SENSITIVE_KEY: &str =
    "(?:token|secret|password|passwd|credential|api[-_]?key|authorization|_auth)";

static PATTERNS: LazyLock<Vec<(Regex, String)>> = LazyLock::new(|| {
    let scheme = r"(?:(?:basic|bearer|token|digest)[ \t]+)?";
    [
        (
            r"(?i)\bBearer\s+[\w.~+/=-]+".to_owned(),
            format!("Bearer {HIDDEN}"),
        ),
        (r"\beyJ[\w-]+\.[\w-]+\.[\w-]+".to_owned(), HIDDEN.to_owned()),
        (
            r"(//[^\s/:@]+):[^\s/@]+@".to_owned(),
            format!("${{1}}:{HIDDEN}@"),
        ),
        (
            format!(r#"(?i)({SENSITIVE_KEY}\w*["']?\s*[:=]\s*["']?){scheme}[^\s"',}}]+"#),
            format!("${{1}}{HIDDEN}"),
        ),
        (
            format!(r#"(?i)(--[\w-]*{SENSITIVE_KEY}[\w-]*[ \t]+["']?)[^\s"',}}]+"#),
            format!("${{1}}{HIDDEN}"),
        ),
    ]
    .into_iter()
    .map(|(pattern, replacement)| (Regex::new(&pattern).expect("static pattern"), replacement))
    .collect()
});

/// Whether an environment variable name marks its value as sensitive.
pub fn is_sensitive(name: &str) -> bool {
    static NAME: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(&format!("(?i){SENSITIVE_KEY}")).expect("static pattern"));
    NAME.is_match(name)
}

/// The redacted tail of an output. Redacting before cutting never leaves half a secret behind.
pub fn excerpt(text: &str, secrets: &[String]) -> String {
    let mut known: Vec<&String> = secrets.iter().filter(|s| s.len() >= 4).collect();
    known.sort_by_key(|secret| std::cmp::Reverse(secret.len()));
    let hidden = known.iter().fold(text.to_owned(), |current, secret| {
        current.replace(secret.as_str(), HIDDEN)
    });
    let redacted = PATTERNS.iter().fold(hidden, |current, (pattern, with)| {
        pattern.replace_all(&current, with.as_str()).into_owned()
    });
    if redacted.is_empty() {
        return "(vazio)".to_owned();
    }
    let skip = redacted.chars().count().saturating_sub(EXCERPT_LIMIT);
    redacted.chars().skip(skip).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_tokens_and_credentials_before_cutting() {
        let text = "Authorization: Bearer abc.def token=s3cr3t //user:pw@host mine";
        let out = excerpt(text, &["mine".to_owned()]);
        for leaked in ["abc.def", "s3cr3t", ":pw@", "mine"] {
            assert!(!out.contains(leaked), "{out}");
        }
    }
}
