import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

const issuer = process.env.AUTH_ISSUER ?? 'http://localhost:48085/default';
const redirectUri = 'http://127.0.0.1:43210/callback';
const verifier = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~';
const challenge = createHash('sha256').update(verifier).digest('base64url');

async function authorize() {
  const url = new URL(`${issuer}/authorize`);
  for (const [key, value] of Object.entries({ response_type: 'code', client_id: 'modular-cli', redirect_uri: redirectUri, scope: 'openid profile', state: 'test-state', code_challenge: challenge, code_challenge_method: 'S256' })) url.searchParams.set(key, value);
  const response = await fetch(url, { redirect: 'manual' });
  assert.equal(response.status, 302);
  const callback = new URL(response.headers.get('location'));
  assert.equal(callback.searchParams.get('state'), 'test-state');
  return callback.searchParams.get('code');
}

async function token(params) {
  return fetch(`${issuer}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
}

test('rejects an incorrect PKCE verifier', async () => {
  const code = await authorize();
  const response = await token({ grant_type: 'authorization_code', client_id: 'modular-cli', redirect_uri: redirectUri, code, code_verifier: 'wrong-verifier-that-is-long-enough-for-pkce-12345' });
  assert.equal(response.status, 400);
});

test('issues configurable claims and a short-lived token and refreshes it', async () => {
  const code = await authorize();
  const response = await token({ grant_type: 'authorization_code', client_id: 'modular-cli', redirect_uri: redirectUri, code, code_verifier: verifier });
  assert.equal(response.status, 200, await response.clone().text());
  const tokens = await response.json();
  assert.ok(tokens.refresh_token);
  const claims = JSON.parse(Buffer.from(tokens.access_token.split('.')[1], 'base64url').toString());
  assert.equal(claims.sub, 'test-user');
  assert.equal(claims.name, 'Test User');
  assert.equal(claims.scope, 'openid profile');
  assert.ok(claims.exp - claims.iat <= 60);
  const refreshed = await token({ grant_type: 'refresh_token', client_id: 'modular-cli', refresh_token: tokens.refresh_token });
  assert.equal(refreshed.status, 200, await refreshed.clone().text());
  const renewed = await refreshed.json();
  const renewedClaims = JSON.parse(Buffer.from(renewed.access_token.split('.')[1], 'base64url').toString());
  assert.equal(renewedClaims.sub, 'test-user');
  assert.equal(renewedClaims.name, 'Test User');
});
