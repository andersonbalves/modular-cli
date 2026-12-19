# Proposal

## Why

The home repeats the menu while the first terminal demonstration sits outside the primary installation path. Readers can copy several unrelated maintenance operations at once. Addon authors leave the site navigation and search when following SDK links, and a props list alone cannot show how an Ink component behaves.

## What Changes

- Give CLI users and Addon authors separate starts, shared guides and a working terminal example on the home page.
- Use a common page structure for Core and Addons, with distinct accents, meaningful curves and a matching diagram theme.
- Turn independent commands into separate copy actions. Use Fumadocs components to explain procedures, file trees and contracts.
- Publish command families, SDK, SDK testing and TUI references inside Fumadocs, with real Ink previews and links between symbols.

## Capabilities

### New Capabilities

- `documentation-experience` adds presentation, navigation, native reference and preview requirements to the static site introduced by `add-documentation-site`. That change is complete in this branch but its documentation-site spec has yet to be archived.

### Modified Capabilities

None. Existing REQ-DOC-01 through REQ-DOC-05 remain applicable.

## Impact

Risk level is rules. Main risks are misleading examples, broken deep links and incomplete type rendering. Work stays in the private app/docs project and its build inputs. Root orchestration may supply additional captures from built public packages. Existing Addons remain compatible. SDK and TUI exports, manifest apiVersion, CLI behavior, trust policy and distribution stay unchanged.

Use GLOSSARY.md terms for Addon, Host and CLI home. Follow ADR 0018 and propose a follow-up ADR for the native reference renderer, local font delivery and revised navigation. Exclude runtime services, a browser Ink emulator, package redesign and changes to CLI acceptance flows.
