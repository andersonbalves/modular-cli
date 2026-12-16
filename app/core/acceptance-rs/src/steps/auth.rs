//! Identity: stored tokens and a scenario-owned identity provider.

use super::{Definition, Outcome, ensure, step};
use crate::world::{LocalServer, World};
use serde_json::{Value, json};
use std::os::unix::fs::PermissionsExt;
use std::time::{SystemTime, UNIX_EPOCH};

fn tokens(world: &World) -> Result<Value, String> {
    let file = world.cli_home()?.join("auth/tokens.json");
    let text = std::fs::read_to_string(file).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

fn update_tokens(world: &World, key: &str, value: Value) -> Outcome {
    let mut current = tokens(world)?;
    current[key] = value;
    let file = world.cli_home()?.join("auth/tokens.json");
    std::fs::write(file, current.to_string()).map_err(|e| e.to_string())
}

/// The value of one query parameter, percent-decoded.
fn parameter(url: &str, name: &str) -> Option<String> {
    let query = url.split_once('?')?.1;
    let raw = query
        .split('&')
        .filter_map(|pair| pair.split_once('='))
        .find(|(key, _)| *key == name)?
        .1;
    let mut bytes = Vec::with_capacity(raw.len());
    let mut input = raw.bytes();
    while let Some(byte) = input.next() {
        match byte {
            b'%' => {
                let hex = [input.next()?, input.next()?];
                bytes.push(u8::from_str_radix(std::str::from_utf8(&hex).ok()?, 16).ok()?);
            }
            b'+' => bytes.push(b' '),
            other => bytes.push(other),
        }
    }
    String::from_utf8(bytes).ok()
}

fn identity_provider(world: &mut World, behavior: &str) -> Outcome {
    let wrong_state = behavior == "estado incorreto";
    let server = LocalServer::start(move |request, origin| {
        let url = request.url().to_owned();
        let path = url.split('?').next().unwrap_or_default();
        let header = |name: &str, value: &str| {
            tiny_http::Header::from_bytes(name, value).expect("valid header")
        };
        let _ = if path == "/.well-known/openid-configuration" {
            let document = json!({
                "authorization_endpoint": format!("{origin}/authorize"),
                "token_endpoint": format!("{origin}/token"),
            });
            request.respond(
                tiny_http::Response::from_string(document.to_string())
                    .with_header(header("content-type", "application/json")),
            )
        } else if path == "/authorize" && wrong_state {
            let redirect = parameter(&url, "redirect_uri").unwrap_or_default();
            let separator = if redirect.contains('?') { '&' } else { '?' };
            let location = format!("{redirect}{separator}code=test-code&state=incorrect-state");
            request
                .respond(tiny_http::Response::empty(302).with_header(header("location", &location)))
        } else {
            request.respond(tiny_http::Response::empty(200))
        };
    })?;
    world
        .env
        .insert("ACCEPTANCE_IDENTITY_ISSUER".to_owned(), server.url.clone());
    world.identity = Some(server);
    Ok(())
}

fn tokens_hidden(world: &World) -> Outcome {
    let current = tokens(world)?;
    let last = world.last()?;
    for key in ["accessToken", "refreshToken"] {
        let token = current[key].as_str().unwrap_or_default();
        ensure(!token.is_empty(), || format!("{key} está vazio"))?;
        ensure(
            !last.stdout.contains(token) && !last.stderr.contains(token),
            || format!("{key} aparece na saída"),
        )?;
    }
    Ok(())
}

pub fn definitions() -> Vec<Definition> {
    vec![
        step(
            "que o token de acesso armazenado está expirado",
            |w, _, _| update_tokens(w, "expiresAt", json!(0)),
        ),
        step(
            "o token de renovação armazenado é inválido",
            |w, _, _| update_tokens(w, "refreshToken", json!("invalid-refresh-token")),
        ),
        step(
            "um provedor de identidade de teste com comportamento {string}",
            |w, a, _| identity_provider(w, &a[0]),
        ),
        step(
            "os tokens armazenados não aparecem na saída",
            |w, _, _| tokens_hidden(w),
        ),
        step("o arquivo de tokens tem permissão 0600", |w, _, _| {
            let file = w.cli_home()?.join("auth/tokens.json");
            let mode = std::fs::metadata(file)
                .map_err(|e| e.to_string())?
                .permissions()
                .mode()
                & 0o777;
            ensure(mode == 0o600, || format!("permissão {mode:o}"))
        }),
        step(
            "o token de acesso armazenado não está expirado",
            |w, _, _| {
                let expires = tokens(w)?["expiresAt"].as_f64().unwrap_or_default();
                let now = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map_err(|e| e.to_string())?
                    .as_millis() as f64;
                ensure(expires > now, || "o token está expirado".to_owned())
            },
        ),
    ]
}
