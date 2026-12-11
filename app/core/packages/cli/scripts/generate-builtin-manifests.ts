// Build step of @modular-cli/cli: writes dist/bootstrap/builtin-manifests.json (design D2).
// Run after `tsc`, with Node's type stripping: `node scripts/generate-builtin-manifests.ts`.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { validatePolicy } from "@modular-cli/engine";
import { generateBuiltinManifests } from "../dist/bootstrap/builtin-manifests.js";
import { embeddedPolicy } from "../dist/bootstrap/embedded-policy.js";

const root = join(import.meta.dirname, "..");
const policy = validatePolicy(embeddedPolicy);
if (policy.isErr()) throw new Error(`embedded policy is invalid: ${policy.error.message}`);

const generated = await generateBuiltinManifests(policy.value, (name) => import(name));
if (generated.isErr())
  throw new Error(`cannot generate built-in manifests: ${generated.error.message}`);

const target = join(root, "dist", "bootstrap", "builtin-manifests.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(generated.value, null, 2)}\n`);
