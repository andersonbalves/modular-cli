# Testing an addon

Spec: [addon-testing-kit](../../../../openspec/specs/addon-testing-kit/spec.md). Gates and thresholds: `flow-first-fcis-typescript`.

## Kit (`@modular-cli/sdk/testing`, REQ-TKIT-01 to 07)

```typescript
import { createTestContext, httpTransportFailure, runCommand } from "@modular-cli/sdk/testing";

const context = createTestContext({
  addonId: "skills",
  // trustTier, env, cwd, grantedPermissions, session (null = logged out), scopes,
  // http, cliSettings, addonSettings, clock
  http: (request) => Response.json([]),      // or httpTransportFailure()
});
const result = await runCommand(command, context, { args: { name: "x" }, options: {} });
expect(result._unsafeUnwrapErr().code).toBe("SKILL_NOT_FOUND");
expect(context.captures.requests[0]?.url).toBe("…"); // also logs, events, spans, ui
expect(context.captures.ui.map((e) => e.type)).toEqual(["spinner.start", "spinner.stop"]);
expect(renderBlocks(result._unsafeUnwrap().blocks ?? [], { width: 60 })).toContain("✔ Sucesso");
```

`createTestContext` returns a `HeadlessContext` whose fake `ui` records `spinner.*` and `progress.*` events in `captures.ui`. `renderBlocks(blocks, { width? })` from the testing entry returns the exact text the host writes, without color: use it for snapshots of human output.

Defaults: tier `official`, signed in, cwd `/workspace`, no env, and `auth.fetch` without a handler fails with `NETWORK/REQUEST_FAILED`. Nothing touches the real network or environment.

`runCommand` runs only `loadHeadless`. Cover separately:

- the manifest: `validateManifest(manifest).isOk()`, and that `resolveMode` returns the expected mode (type the looked-up command as `CommandDefinition`: the literal union kept by `defineAddon` makes `tsc` reject `.resolveMode` and `.loadTui`, while Vitest still passes) for a given `ExecutionEnv` (`{ isTty, isCi, jsonOutput, forceNoTui, simulateTui }`);
- `loadTui()`: resolves to a module with `View` (otherwise the manifest line counts as uncovered);
- the view, below.

## Conformance (`verifyAddon`, REQ-TKIT-08)

```typescript
const report = await verifyAddon({
  manifest,
  supportedApiVersions: [1], // versions of the targeted host
  fixtures: [
    { command: "skills list", expect: { ok: true } },
    { command: "skills list", expect: { ok: false, category: "AUTH", code: "NO_SESSION" }, context: { session: null } },
    { command: "skills list", cancel: true },               // required when permissions.auth
    { command: "skills add", renderView: (View, props) => {} }, // one per command with loadTui
  ],
});
expect(report.passed).toBe(true);
// Views using useKeybindings or the theme: render them inside KeymapProvider and ThemeProvider.
```

Checks: `manifest`, `api-version`, `lazy-loading`, `headless`, `blocks` (every returned block decodes), `terminal-writes` (no `process.stdout.write` or `console` during a fixture), `serialization`, `errors` (needs one failing `expect`), `cancellation`, `views`. A command without an `expect` fixture is `missing`, which does not pass. Static view imports in the manifest module are not detected.

## Views (`ink-testing-library`)

```tsx
const onExit = vi.fn();
const app = render(
  <ThemeProvider theme="dark" colorEnabled={false}>
    <View input={{ args: {}, options: {} }} context={createTestContext()} onExit={onExit} />
  </ThemeProvider>,
);
await new Promise((r) => setTimeout(r, 30)); // Ink renders and reads input asynchronously
expect(app.lastFrame()).toContain("…");
app.stdin.write("q");
await new Promise((r) => setTimeout(r, 30));
expect(onExit).toHaveBeenCalledWith(0);
app.unmount();
```

Add `<KeymapProvider addonId="…">` inside `ThemeProvider` when the view uses `useKeybindings` or `useCancelableAction`; the host provides both.
