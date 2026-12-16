import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Given, Then } from "@cucumber/cucumber";
import type { CliWorld } from "./support/world.ts";

const GATEWAY = "http://localhost:44318";
const STUB = "http://localhost:48086";
const COLLECTED = fileURLToPath(new URL("../../../../server/.data/otel/", import.meta.url));
const WAIT_MS = 30_000;

interface Span {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly kind?: number;
}
interface Attribute {
  readonly key: string;
  readonly value: { readonly stringValue?: string; readonly boolValue?: boolean };
}
interface LogRecord {
  readonly traceId?: string;
  readonly body?: { readonly stringValue?: string };
  readonly attributes?: readonly Attribute[];
}
interface Collected {
  readonly spans: readonly Span[];
  readonly resources: readonly (readonly Attribute[])[];
  readonly logs: readonly LogRecord[];
  readonly raw: string;
}

const lines = (text: string): unknown[] =>
  text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as unknown];
      } catch {
        return [];
      }
    });

const collected = async (): Promise<Collected> => {
  const read = (name: string) => readFile(join(COLLECTED, name), "utf8").catch(() => "");
  const [tracesText, logsText] = await Promise.all([read("traces.json"), read("logs.json")]);
  const spans: Span[] = [];
  const resources: (readonly Attribute[])[] = [];
  for (const document of lines(tracesText) as {
    resourceSpans?: {
      resource?: { attributes?: Attribute[] };
      scopeSpans?: { spans?: Span[] }[];
    }[];
  }[]) {
    for (const resource of document.resourceSpans ?? []) {
      resources.push(resource.resource?.attributes ?? []);
      for (const scope of resource.scopeSpans ?? []) spans.push(...(scope.spans ?? []));
    }
  }
  const logs: LogRecord[] = [];
  for (const document of lines(logsText) as {
    resourceLogs?: { scopeLogs?: { logRecords?: LogRecord[] }[] }[];
  }[]) {
    for (const resource of document.resourceLogs ?? []) {
      for (const scope of resource.scopeLogs ?? []) logs.push(...(scope.logRecords ?? []));
    }
  }
  return { spans, resources, logs, raw: `${tracesText}\n${logsText}` };
};

const waitFor = async <T>(description: string, probe: () => Promise<T | undefined>): Promise<T> => {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const found = await probe();
    if (found !== undefined) return found;
    if (Date.now() > deadline) {
      throw new Error(`Tempo esgotado esperando: ${description}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
};

/** The records `--debug-telemetry` printed to stderr, one JSON object per line. */
const debugRecords = (world: CliWorld): { t: string; [key: string]: unknown }[] =>
  lines(world.last.stderr).filter(
    (record): record is { t: string } =>
      typeof record === "object" &&
      record !== null &&
      typeof (record as { t?: unknown }).t === "string",
  );

const traceIdOf = (world: CliWorld): string => {
  assert.ok(
    world.traceId,
    'Nenhum trace id: use o passo "o stderr contém registros de telemetria de um único trace".',
  );
  return world.traceId;
};

Given("que os coletores de telemetria estão no ar", async function () {
  const response = await fetch(`${GATEWAY}/v1/traces`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }).catch(() => undefined);
  assert.ok(response?.ok, `O coletor não responde em ${GATEWAY}. Suba com "task otel:up".`);
});

Given("o registro de requisições do stub Devin está vazio", async function () {
  const response = await fetch(`${STUB}/_requests`, { method: "DELETE" }).catch(() => undefined);
  assert.equal(
    response?.status,
    204,
    'O stub Devin não responde ou é antigo. Recrie-o com "docker compose -f server/compose.yaml up -d --force-recreate devin".',
  );
});

Given("um servidor HTTP de terceiros local", async function (this: CliWorld) {
  const server = createServer((request, response) => {
    this.thirdPartyRequests.push(request.headers);
    response.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  this.thirdParty = server;
  this.thirdPartyUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/dados`;
});

Then("o stderr contém registros de telemetria de um único trace", function (this: CliWorld) {
  const spans = debugRecords(this).filter((record) => record.t === "span");
  assert.ok(spans.length > 0, `Nenhum registro de span no stderr:\n${this.safe(this.last.stderr)}`);
  const traces = new Set(spans.map((span) => String(span["traceId"])));
  assert.equal(traces.size, 1, `Mais de um trace no stderr: ${[...traces].join(", ")}`);
  this.traceId = [...traces][0];
});

Then(
  "o stderr contém um registro de telemetria do tipo {string}",
  function (this: CliWorld, type: string) {
    assert.ok(
      debugRecords(this).some((record) => record.t === type),
      `Nenhum registro "${type}" no stderr:\n${this.safe(this.last.stderr)}`,
    );
  },
);

Then(
  "o stderr não contém registros de telemetria do tipo {string}",
  function (this: CliWorld, type: string) {
    assert.ok(
      !debugRecords(this).some((record) => record.t === type),
      `Há registros "${type}" no stderr:\n${this.safe(this.last.stderr)}`,
    );
  },
);

Then("o stderr contém um registro de auditoria {string}", function (this: CliWorld, name: string) {
  assert.ok(
    debugRecords(this).some((record) => record.t === "audit" && record["name"] === name),
    `Nenhum evento de auditoria "${name}" no stderr:\n${this.safe(this.last.stderr)}`,
  );
  this.traceId ??= String(debugRecords(this).find((record) => record.t === "audit")?.["traceId"]);
});

Then("o coletor Datadog emulado recebe esse trace", async function (this: CliWorld) {
  const traceId = traceIdOf(this);
  await waitFor(`o trace ${traceId} no coletor`, async () =>
    (await collected()).spans.some((span) => span.traceId === traceId) ? true : undefined,
  );
});

Then("o trace exportado contém o span {string}", async function (this: CliWorld, name: string) {
  const traceId = traceIdOf(this);
  await waitFor(`o span "${name}" do trace ${traceId}`, async () =>
    (await collected()).spans.some((span) => span.traceId === traceId && span.name === name)
      ? true
      : undefined,
  );
});

Then(
  "o trace exportado contém o span {string} filho do span {string}",
  async function (this: CliWorld, child: string, parent: string) {
    const traceId = traceIdOf(this);
    await waitFor(`"${child}" filho de "${parent}" no trace ${traceId}`, async () => {
      const spans = (await collected()).spans.filter((span) => span.traceId === traceId);
      const parentSpan = spans.find((span) => span.name === parent);
      return parentSpan !== undefined &&
        spans.some((span) => span.name === child && span.parentSpanId === parentSpan.spanId)
        ? true
        : undefined;
    });
  },
);

Then("o trace exportado contém um span de cliente HTTP", async function (this: CliWorld) {
  const traceId = traceIdOf(this);
  await waitFor(`um span de cliente no trace ${traceId}`, async () =>
    (await collected()).spans.some((span) => span.traceId === traceId && span.kind === 3)
      ? true
      : undefined,
  );
});

Then(
  "o recurso exportado tem {string} igual a {string}",
  async function (this: CliWorld, key: string, value: string) {
    const traceId = traceIdOf(this);
    const data = await waitFor(`o trace ${traceId}`, async () => {
      const current = await collected();
      return current.spans.some((span) => span.traceId === traceId) ? current : undefined;
    });
    assert.ok(
      data.resources.some((attributes) =>
        attributes.some((item) => item.key === key && item.value.stringValue === value),
      ),
      `Nenhum recurso com ${key}=${value}.`,
    );
  },
);

Then(
  "o coletor Datadog emulado recebe o log {string} do trace",
  async function (this: CliWorld, text: string) {
    const traceId = traceIdOf(this);
    await waitFor(`o log "${text}" do trace ${traceId}`, async () =>
      (await collected()).logs.some(
        (log) => log.traceId === traceId && (log.body?.stringValue ?? "").includes(text),
      )
        ? true
        : undefined,
    );
  },
);

Then(
  "o coletor Datadog emulado recebe o evento de auditoria {string} do trace",
  async function (this: CliWorld, name: string) {
    const traceId = traceIdOf(this);
    await waitFor(`o evento de auditoria "${name}" do trace ${traceId}`, async () =>
      (await collected()).logs.some(
        (log) =>
          log.traceId === traceId &&
          log.body?.stringValue === name &&
          log.attributes?.some((item) => item.key === "audit" && item.value.boolValue === true),
      )
        ? true
        : undefined,
    );
  },
);

Then(
  "nada do coletor Datadog emulado contém {string}",
  async function (this: CliWorld, text: string) {
    const traceId = traceIdOf(this);
    // The trace must have arrived, otherwise "nothing contains the text" proves nothing.
    await waitFor(`os logs do trace ${traceId}`, async () =>
      (await collected()).logs.some((log) => log.traceId === traceId) ? true : undefined,
    );
    assert.ok(!(await collected()).raw.includes(text), `O coletor recebeu "${text}".`);
  },
);

Then("o stub Devin recebeu o traceparent do trace exportado", async function (this: CliWorld) {
  const traceId = traceIdOf(this);
  const received = await waitFor("a requisição no stub Devin", async () => {
    const response = await fetch(`${STUB}/_requests`);
    const requests = (await response.json()) as { traceparent: string | null }[];
    return requests.length > 0 ? requests : undefined;
  });
  assert.ok(
    received.some((request) =>
      new RegExp(`^00-${traceId}-[0-9a-f]{16}-01$`).test(request.traceparent ?? ""),
    ),
    `Nenhum traceparent do trace ${traceId}: ${JSON.stringify(received)}`,
  );
});

Then("o servidor de terceiros recebeu uma requisição", function (this: CliWorld) {
  assert.equal(this.thirdPartyRequests.length, 1);
});

Then(
  "o servidor de terceiros não recebeu o cabeçalho {string}",
  function (this: CliWorld, header: string) {
    assert.ok(
      this.thirdPartyRequests.length > 0,
      "O servidor de terceiros não recebeu requisições.",
    );
    for (const headers of this.thirdPartyRequests as IncomingHttpHeaders[]) {
      assert.equal(headers[header.toLowerCase()], undefined, `O servidor recebeu ${header}.`);
    }
  },
);

Then(
  "o diretório {string} da CLI não tem arquivos",
  async function (this: CliWorld, relative: string) {
    const names = await readdir(join(this.cliHome, relative)).catch(() => [] as string[]);
    assert.deepEqual(names, []);
  },
);
