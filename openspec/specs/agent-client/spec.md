# agent-client Specification

## Purpose

Lets an addon wrap any coding agent that speaks the Agent Client Protocol (ACP) over stdio and present its sessions in the CLI's TUI with the shared components, theme and shortcuts.

## Requirements

### Requirement: REQ-AGENT-01 Start and handshake
The client SHALL start the agent only through the process port, send `initialize` with protocol version 1, no file system and no terminal capability, and client name and version. It SHALL accept protocol version 1 only. While starting, the view SHALL show a spinner naming the agent.

#### Scenario: Compatible agent
- **WHEN** the agent answers `initialize` with `protocolVersion: 1`
- **THEN** the client records the agent capabilities and opens a session

#### Scenario: Incompatible agent
- **WHEN** the agent answers with another protocol version
- **THEN** the view shows `VALIDATION/AGENT_INCOMPATIBLE` naming the expected and received versions, the process is killed and the command exits with code 2

#### Scenario: Agent dies while starting
- **WHEN** the process exits before answering `initialize`
- **THEN** the view shows `INTERNAL/AGENT_START_FAILED` with the exit status and the last stderr lines, sanitized

#### Scenario: Handshake timeout
- **WHEN** the agent does not answer `initialize` within the start timeout
- **THEN** the view shows `NETWORK/AGENT_TIMEOUT` and the process is killed

### Requirement: REQ-AGENT-02 Authentication
When the agent reports that authentication is required, the view SHALL list the agent's authentication methods, call `authenticate` with the one the user picks and then retry opening the session. Credentials SHALL stay with the agent: the client never reads, stores or logs them.

#### Scenario: Login required
- **WHEN** `session/new` fails with the protocol's auth-required error and the agent offers `devin-browser`
- **THEN** the view lists that method, and after a successful `authenticate` the session opens

#### Scenario: Login fails
- **WHEN** `authenticate` fails
- **THEN** the view shows `AUTH/AGENT_AUTH_FAILED` with the agent's message and lets the user pick again or exit

### Requirement: REQ-AGENT-03 Sessions
The client SHALL open a new session in the current directory, or load a given session when the agent supports `loadSession`, replaying its history into the transcript. When the agent supports session listing, it SHALL offer a picker of the agent's sessions for the current directory, newest first.

#### Scenario: Resume by id
- **WHEN** the command asks to resume session `s1` and the agent supports `loadSession`
- **THEN** the transcript shows the replayed history of `s1` before the prompt becomes active

#### Scenario: Continue latest
- **WHEN** the command asks to continue and the agent lists sessions
- **THEN** the most recently updated session for the current directory is loaded, or a new one opens if there is none

#### Scenario: Unsupported load
- **WHEN** resume is asked and the agent does not support `loadSession`
- **THEN** the view shows `VALIDATION/AGENT_UNSUPPORTED` naming the capability and does not open a session

#### Scenario: Unknown session
- **WHEN** the agent fails to load `s9`
- **THEN** the view shows `NOT_FOUND/AGENT_SESSION_NOT_FOUND` naming `s9` and offers the picker

### Requirement: REQ-AGENT-04 Transcript state
The transcript SHALL be a pure function of the ordered session updates for the open session: message and thought chunks append to the current entry of their kind, tool calls are created and then updated by id, a plan replaces the previous plan, and command, mode and config option updates replace their lists. Updates for other sessions and unknown kinds SHALL be ignored.

#### Scenario: Streaming message
- **WHEN** chunks `Ol`, `á` and ` mundo` of an agent message arrive
- **THEN** the transcript has one agent entry with text `Olá mundo`

#### Scenario: Tool call update
- **WHEN** a tool call `t1` is created as `pending` and later updated to `completed` with a diff
- **THEN** the transcript has one entry for `t1` with status `completed` and the diff

#### Scenario: Update for an unknown tool call
- **WHEN** an update arrives for tool call `t9` that was never created
- **THEN** an entry for `t9` is created from the fields present

#### Scenario: Determinism (property)
- **WHEN** the same sequence of updates is reduced twice from the same state
- **THEN** both transcripts are equal, and splitting any message into chunks differently yields the same text

### Requirement: REQ-AGENT-05 Transcript presentation
The view SHALL render user and agent messages (agent messages as markdown), thoughts collapsed by default, tool calls with kind, title, status symbol and file locations, diff content as a diff, text and terminal content as text, and the plan as a task list. Finished entries SHALL NOT be redrawn, and streaming redraws SHALL be throttled.

#### Scenario: Tool call card
- **WHEN** an `edit` tool call on `src/a.ts` completes with a diff
- **THEN** the card shows the kind, the title, `src/a.ts`, a done symbol and the diff

#### Scenario: Plan
- **WHEN** a plan arrives with entries `pending`, `in_progress` and `completed`
- **THEN** it renders as a task list with statuses pending, running and done

#### Scenario: Fast stream
- **WHEN** 1000 chunks arrive within one second
- **THEN** the screen is redrawn at most 30 times in that second and the final text is complete

### Requirement: REQ-AGENT-06 Prompt turn
Submitting the prompt SHALL send `session/prompt` with the text and the accepted mentions as the wrapper encodes them (rewritten text or resource links), show the user message in the transcript, and show a working line with a spinner and the elapsed time until the turn ends. A turn ending by `max_tokens`, `max_turn_requests` or `refusal` SHALL show a warning naming the reason.

#### Scenario: Turn ends normally
- **WHEN** the agent answers the prompt with `end_turn`
- **THEN** the working line disappears and the prompt accepts a new submission

#### Scenario: Refusal
- **WHEN** the turn ends with `refusal`
- **THEN** a warning states that the agent refused, and the prompt stays usable

#### Scenario: Submit during a turn
- **WHEN** the user presses `enter` while a turn is running and the agent does not accept mid-turn prompts
- **THEN** nothing is sent and the text stays in the field

### Requirement: REQ-AGENT-07 Interrupt and exit
`esc` during a turn SHALL send `session/cancel`, answer every pending permission request as cancelled, and mark the turn as interrupted once it ends. `ctrl+c` SHALL cancel any turn, close the session when supported, kill the process and exit with `CANCELLED`. The command `/exit` SHALL do the same and exit with 0.

#### Scenario: Esc interrupts
- **WHEN** a turn is running and the user presses `esc`
- **THEN** `session/cancel` is sent once, the turn ends with stop reason `cancelled`, and the transcript marks it interrupted

#### Scenario: Esc when idle
- **WHEN** no turn is running and the completion list is closed
- **THEN** `esc` does nothing

#### Scenario: ctrl+c
- **WHEN** the user presses `ctrl+c` during a turn
- **THEN** the agent process is gone before the CLI exits, and the exit code is 130

### Requirement: REQ-AGENT-08 Permission requests
A permission request SHALL pause the prompt and show the tool call (title, kind, locations, and its diff or command when present) with the agent's options in the order given, each with its kind. The selected option SHALL be returned to the agent. Requests SHALL be shown one at a time in arrival order. `esc` on a request SHALL interrupt the turn as in REQ-AGENT-07.

#### Scenario: Allow once
- **WHEN** the agent asks permission to run `pnpm test` with options allow once, allow always and reject once, and the user picks allow once
- **THEN** the agent receives the allow-once option id and the prompt returns after the turn ends

#### Scenario: Two requests
- **WHEN** a second request arrives while the first is shown
- **THEN** the second is shown only after the first is answered

#### Scenario: Request after cancel
- **WHEN** a request arrives after the turn was cancelled
- **THEN** it is answered as cancelled without being shown

### Requirement: REQ-AGENT-09 Commands, modes and config options
The prompt SHALL complete `/` with the agent's advertised commands and the client commands `/exit`, `/sessions`, and `/mode` and `/model` when the agent offers modes or a model option. A selected agent command SHALL be sent as prompt text. Mode and config option changes SHALL use the protocol's setters and show the current values in the status bar. `shift+tab` SHALL cycle the agent's modes.

#### Scenario: Agent command
- **WHEN** the agent advertises `/review` and the user submits `/review src`
- **THEN** `session/prompt` is sent with text `/review src`

#### Scenario: Change model
- **WHEN** the user runs `/model` and picks a model from the agent's model option
- **THEN** the client sets that option and the status bar shows the new model

#### Scenario: Cycle mode
- **WHEN** the agent offers modes `normal` and `accept-edits`, the current one is `normal`, and the user presses `shift+tab`
- **THEN** the client sets mode `accept-edits` and the status bar shows it

#### Scenario: Setter fails
- **WHEN** the agent rejects a mode change
- **THEN** the status bar keeps the previous mode and a warning shows the agent's message

### Requirement: REQ-AGENT-10 Mentions
The client SHALL let the wrapper provide mention completion: typing `@` asks the wrapper's provider for items matching the query. An accepted item SHALL stay in the text as `@label`, and the wrapper SHALL choose how it is sent: as text rewritten by the wrapper (Devin: `@<absolute path>`) or as a resource link carrying its URI. Without a provider, `@` text SHALL be sent as typed.

#### Scenario: File mention rewritten as text
- **WHEN** the user accepts `@src/main.ts` and submits `explique @src/main.ts` with a wrapper that rewrites mentions to absolute paths
- **THEN** the prompt text carries `@<absolute path>/src/main.ts` and no resource link

#### Scenario: File mention as a resource link
- **WHEN** the wrapper chooses resource links and the user submits `explique @src/main.ts` after accepting it
- **THEN** the prompt carries the text and a resource link to the file's URI

#### Scenario: Edited mention
- **WHEN** the user accepts a mention and then deletes part of its label
- **THEN** that mention is no longer rewritten or attached

### Requirement: REQ-AGENT-11 Agent failure during a session
If the agent process exits while the view is open, the view SHALL show `INTERNAL/AGENT_EXITED` with the exit status and the last stderr lines, keep the transcript, and offer to restart, which starts the agent again and loads the same session when supported.

#### Scenario: Crash and restart
- **WHEN** the agent exits with code 1 during a turn and the user chooses restart
- **THEN** a new process starts and the same session is loaded

### Requirement: REQ-AGENT-12 Untrusted agent output
Every message from the agent SHALL be decoded before use; a malformed message SHALL be ignored and logged at debug level without its content, and SHALL NOT crash the view. All agent text SHALL be sanitized of terminal control sequences before rendering.

#### Scenario: Malformed update
- **WHEN** the agent sends a `session/update` whose update is not an object
- **THEN** the update is ignored, a debug log records the method name, and the session continues

#### Scenario: Escape sequences
- **WHEN** an agent message contains an escape sequence that clears the screen
- **THEN** the sequence is not written to the terminal

### Requirement: REQ-AGENT-13 Privacy
Prompts, agent messages, tool call content, file paths and command arguments SHALL NOT be written to logs or telemetry. Telemetry MAY record the agent name, protocol version, counts, durations and stop reasons.

#### Scenario: Telemetry of a turn
- **WHEN** a turn with two tool calls ends
- **THEN** the recorded event has the stop reason, the duration and `toolCalls: 2`, and no attribute contains prompt or file text

### Requirement: REQ-AGENT-14 Full-screen chat layout
When the view is mounted full screen, the prompt (or what replaces it), the status bar and the key hints SHALL stay at the bottom, and the transcript SHALL fill the rest of the body the Host leaves it (REQ-TUI-16), showing its latest lines. `pgup` and `pgdown` SHALL scroll the transcript by one page, and new output SHALL NOT move a transcript the reader scrolled up. Mounted inline, the view SHALL keep today's rendering.

#### Scenario: Fixed prompt
- **WHEN** a full-screen chat of 30 rows has a transcript longer than the screen
- **THEN** the Host header holds the first row, the prompt, status bar and key hints occupy the last rows, and the rows between show the end of the transcript

#### Scenario: Scroll back
- **WHEN** the user presses `pgup` in that chat
- **THEN** the transcript shows the page above, and the key hints include `pgup`/`pgdown`

#### Scenario: Output while scrolled up
- **WHEN** the agent streams a message while the user is scrolled up
- **THEN** the visible lines stay the same and a line says there are new messages, until `pgdown` reaches the bottom

### Requirement: REQ-AGENT-15 Distribution outside the public API
The ACP client and its chat view SHALL ship as the example library `@modular-cli/acp-kit`, published with the example addons, and SHALL NOT be part of the public API. No package of the public API (`sdk`, `tui-components`, `ui-core`) SHALL depend on the ACP SDK or contain ACP protocol code. An addon that uses the kit SHALL declare it as an ordinary dependency, installed with the addon; the Host SHALL NOT provide or share it.

#### Scenario: Public API without ACP
- **WHEN** the dependencies and sources of the public API packages are inspected
- **THEN** none depends on `@agentclientprotocol/sdk` and no `@modular-cli/agent-client` package exists

#### Scenario: Addon installs the kit
- **WHEN** an addon that depends on `@modular-cli/acp-kit` is installed from the registry
- **THEN** the kit is installed in the addon's own dependencies and its view still uses the Host's single `react`, `ink`, `sdk` and `tui-components`

#### Scenario: Behavior unchanged
- **WHEN** the Devin addon chats with the scripted agent after the move
- **THEN** the session, transcript, permissions, mentions and full-screen layout behave as REQ-AGENT-01..14 describe
