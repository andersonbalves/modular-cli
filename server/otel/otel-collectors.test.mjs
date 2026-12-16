import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Integration test: needs `task otel:up`. Skipped unless MODULAR_CLI_OTEL_TEST=1.
const enabled = process.env.MODULAR_CLI_OTEL_TEST === '1';
const gateway = process.env.OTEL_GATEWAY_URL ?? 'http://localhost:54318';
const tracesFile = new URL('../.data/otel/traces.json', import.meta.url);

const traceId = `a${randomBytes(15).toString('hex')}1`;
const spanId = 'b'.repeat(16);

const payload = {
  resourceSpans: [{
    resource: { attributes: [{ key: 'service.name', value: { stringValue: 'modular-cli' } }] },
    scopeSpans: [{
      scope: { name: 'otel-collectors-test' },
      spans: [{ traceId, spanId, name: 'otel-collectors-test', kind: 1, startTimeUnixNano: '1700000000000000000', endTimeUnixNano: '1700000001000000000' }],
    }],
  }],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a trace posted to the gateway arrives in the emulated Datadog output', { skip: !enabled }, async () => {
  const response = await fetch(`${gateway}/v1/traces`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  assert.equal(response.status, 200);
  let found = false;
  for (let attempt = 0; attempt < 40 && !found; attempt += 1) {
    found = await readFile(tracesFile, 'utf8').then((text) => text.includes(traceId), () => false);
    if (!found) await sleep(250);
  }
  assert.ok(found, `trace ${traceId} not found in server/.data/otel/traces.json`);
});
