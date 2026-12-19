import type { PreparedOperation } from "@modular-cli/module-api";
import { cliError } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import {
  createInstallProgressState,
  reduceInstallProgressState,
} from "./install-progress.state.js";

const makePrepared = (requiresConsent: boolean): PreparedOperation => ({
  id: "p1",
  operation: "install",
  previews: [
    {
      packageName: "@acme/x",
      version: "1.0.0",
      trustTier: requiresConsent ? "community" : "official",
      origin: "registry",
      declared: {},
      effective: { auth: false, env: [], spawn: [] },
      ceiling: { auth: false, env: [], spawn: [] },
      existingGrant: [],
      existingSpawnGrant: [],
      requiresConsent,
    },
  ],
});

describe("install-progress.state reducer", () => {
  test("transitions through preparing -> consent/committing -> done, cancel and error", () => {
    const initial = createInstallProgressState("@acme/x");
    expect(initial.phase).toBe("preparing");

    const consent = reduceInstallProgressState(initial, {
      type: "prepared",
      prepared: makePrepared(true),
    });
    expect(consent.phase).toBe("consent");
    // prepared ignored when not preparing
    expect(
      reduceInstallProgressState(consent, { type: "prepared", prepared: makePrepared(false) })
        .phase,
    ).toBe("consent");

    const committing = reduceInstallProgressState(consent, {
      type: "commit_started",
      prepared: makePrepared(true),
    });
    expect(committing.phase).toBe("committing");
    // cannot cancel once committing
    expect(reduceInstallProgressState(committing, { type: "cancelled" }).phase).toBe("committing");

    const done = reduceInstallProgressState(committing, { type: "committed", installed: [] });
    expect(done.phase).toBe("done");
    expect(reduceInstallProgressState(done, { type: "cancelled" }).phase).toBe("done");

    const autoCommit = reduceInstallProgressState(initial, {
      type: "prepared",
      prepared: makePrepared(false),
    });
    expect(autoCommit.phase).toBe("committing");

    expect(reduceInstallProgressState(initial, { type: "cancelled" }).phase).toBe("cancelled");
    expect(
      reduceInstallProgressState(initial, {
        type: "failed",
        error: cliError.internal("NPM_FAILED", "fail"),
      }).phase,
    ).toBe("error");
  });
});
