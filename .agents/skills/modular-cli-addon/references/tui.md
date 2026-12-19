# TUI views

Spec: [tui-components](../../../../openspec/specs/tui-components/spec.md). Exports: `app/api/packages/tui-components/src/index.ts`.

`loadTui` resolves to a module exporting `View`, a function component receiving `{ input, context, onExit }`. The headless handler does not run in TUI mode: the view calls the same application/domain code itself. End the view with `onExit(code)`; on failure, show a `StatusAlert` and exit with `exitCodeOf(error)`.

To see each component and its props before using it, run `showcase gallery` ([showcase README](../../../../app/addons-examples/packages/showcase/README.md)).

The host mounts the view inside the theme provider, the keymap provider and an error boundary (REQ-TUI-06, 07).

## Components (REQ-TUI-05)

| Kind | Exports |
|---|---|
| Layout | `Stack`, `Row`, `Panel`, `Divider`, `KeyHintBar`, `ScrollView` |
| Data | `Text`, `Badge`, `StatusAlert`, `Spinner`, `DataTable`, `TreeView`, `ProgressBar`, `TaskList` |
| Input | `SelectList`, `MultiSelectList`, `TextInput`, `PromptInput` (multi-line, with `/` and `@` completion triggers) |
| Rich text | `Markdown`, `DiffView`, `Collapsible` |

`TextInput` props: `initialValue`, `placeholder`, `onChange(value)`, `onSubmit(value)` (enter), `isFocused`. It stays mounted and keeps its value until you unmount it. For the other props, read the component source.

A validation failure in a form may stay on screen for a retry; leaving then exits with that error's code.

`ProgressBar` (`value`, `total?`; indeterminate without `total`) and `TaskList` (`items`, each with a `pending`, `running`, `done`, `failed` or `skipped` status) draw the same text as the headless progress line and status symbols, so a command looks alike in both modes (REQ-TUI-08, 09).

Color comes from semantic tokens (`<Text tone="status.error">`), never literal colors (REQ-TUI-02, 03); meaning must survive `NO_COLOR`.

## Full screen (REQ-ADDON-10, REQ-TUI-16)

A view is inline by default: it renders below the command and stays in the scrollback. `loadTui` returning `{ View, fullScreen: true }` mounts it on the alternate screen, restored on exit; use it for views that own the terminal, like a chat. `useScreen()` gives `{ fullScreen, rows, columns }` of the body, below the Host header. Every view gets that one-row header (addon id and subcommand path) and a reserved footer that takes no row while empty (REQ-TUI-19/20): never draw into them and never size from `useWindowSize()`. Nothing scrolls by itself there: pin the footer in a `Box height={rows}` and put the growing content in a `ScrollView active` (REQ-TUI-17/18): it shows the end, scrolls with `pgup`/`pgdown` and keeps the reader's place when content grows; its parent must have a height. The layout is the addon's; the kit's `AgentChatView` is one example. Outside an interactive terminal the request is ignored. In tests, `<TerminalProvider fullScreen rows={20}>` fixes the values.

## Keys (REQ-TUI-04)

`ctrl+c`, `esc` and `?` are reserved by the keymap.

- `ctrl+c`: the host aborts and exits 130. Leave it alone; handling it with Ink's `useInput` can override the exit code.
- `useKeybindings({ q: () => onExit(0), enter: confirm })` registers shortcuts; reserved keys registered there are ignored.
- Shortcuts still fire while a text field is focused (only `?` is held back): ignore letter keys while editing.
- `esc` to leave the screen: register `useBackHandler(handler, active)`. The topmost active handler runs, so an open completion list closes before the screen leaves. With no handler, `esc` does nothing.
- Show the live keys in a `KeyHintBar`.

Long work: `const { run, signal } = useCancelableAction("<id>")`; pass `signal` to `fetch` so `ctrl+c` cancels it.

Keep state transitions in a pure `<screen>.state.ts` reducer. `react` and `ink` are the host's copies (REQ-TUI-01): declare them as peers.
