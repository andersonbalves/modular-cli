# component-demo-gifs Specification

## Purpose

Give every public TUI component a reproducible animated demonstration, generated from the real Showcase gallery, so readers see live behavior on the site and in plain Markdown.

## Requirements

### Requirement: REQ-GIF-01 One demo per public component
The repository SHALL hold one animated GIF for every public visual component of `@modular-cli/tui-components` that the Showcase catalog lists, plus one overview of the gallery. The set MUST follow the catalog without a hand-kept list. The overview SHALL select every catalog component in catalog order, pausing on each long enough to see its preview.

#### Scenario: New component in the catalog
- **WHEN** a component is added to the Showcase catalog and the demos are generated
- **THEN** a GIF named after that component exists under `docs/media/`
- **AND** no scenario file or list was edited by hand

#### Scenario: Excluded export
- **WHEN** an export is declared excluded from the Showcase with a reason
- **THEN** no GIF is generated or required for it

#### Scenario: Overview covers the catalog
- **WHEN** the overview GIF is generated
- **THEN** its recording shows each catalog component selected in the gallery, in catalog order, from the first to the last

### Requirement: REQ-GIF-02 Recording source
Each component GIF SHALL derive from an isolated recording of the built `showcase demo <Component>` command, which renders only that component, driven by synthetic keys; the overview SHALL derive from `showcase gallery`. Recordings use the capture rules of the documentation site: temporary homes, allowlisted environment, telemetry disabled and no user credentials.

#### Scenario: Only the component is shown
- **WHEN** the GIF of `SelectList` is generated
- **THEN** no frame shows the gallery's component list or another component

#### Scenario: Isolated run
- **WHEN** demos are generated on a machine with a real `~/.modular-cli`
- **THEN** the recording never reads or writes it
- **AND** an expectation that is not visible on the terminal fails the run naming the component

#### Scenario: Interrupted generation
- **WHEN** generation is interrupted
- **THEN** children terminate, temporary state is removed and the previously committed GIFs are unchanged

### Requirement: REQ-GIF-03 Format
Every GIF SHALL loop forever, use one landscape size shared by all component GIFs, use the site's Catppuccin palette and cap idle time. Its first frame SHALL already show the component (or, for the overview, the gallery); time before the command paints its first frame MUST NOT appear. Frames MUST keep the component readable at the width of the guide content.

#### Scenario: Looping
- **WHEN** a GIF is opened in a browser or in a Markdown preview
- **THEN** it restarts after its last frame without user action

#### Scenario: Uniform grid
- **WHEN** the demos of all components are placed side by side
- **THEN** their width and height are identical and the width is greater than the height

#### Scenario: No empty start
- **WHEN** a GIF is shown before it plays, under reduced motion or as a still
- **THEN** its first frame shows the component, not an empty terminal

### Requirement: REQ-GIF-04 Explicit generation
GIFs SHALL be generated only by the explicit documentation GIF task and committed. Site builds and the pre-push gate MUST NOT regenerate or require the converter.

#### Scenario: Site build without the converter
- **WHEN** the site is built on a machine without the GIF converter
- **THEN** the build succeeds using the committed GIFs

#### Scenario: Missing converter on generation
- **WHEN** the generation task runs without the converter installed
- **THEN** it stops before any recording and names the tool and its installation page

### Requirement: REQ-GIF-05 Completeness check
The build SHALL fail when the Showcase catalog lists a component with no committed GIF, or when a committed GIF matches no catalog component, naming each. It MUST NOT compare GIF bytes.

#### Scenario: Missing demo
- **WHEN** the catalog gains a component and no GIF was generated
- **THEN** the build fails naming the component and the generation task

#### Scenario: Orphan demo
- **WHEN** a component leaves the catalog and its GIF remains
- **THEN** the build fails naming the file

### Requirement: REQ-GIF-06 Where demos appear
Each component's guide page and its reference page SHALL show its GIF with a text alternative describing the keys used. The Componentes TUI index, the Showcase page and the Showcase and TUI components READMEs SHALL show the gallery overview; the READMEs SHALL embed it with a relative path that renders in plain Markdown.

#### Scenario: Component page
- **WHEN** a reader opens the guide or the reference page of a component with a GIF
- **THEN** the GIF is shown with alt text and the keys that were pressed
- **AND** the page works with external requests blocked

#### Scenario: Reduced motion
- **WHEN** the reader prefers reduced motion
- **THEN** the page does not autoplay the GIF and offers an explicit play control

### Requirement: REQ-GIF-07 Demo of the Devin example addon
The repository SHALL hold a GIF of the `devin` example addon at `docs/media/addons/devin.gif`, generated by the same task and capture rules as the component demos, with a scripted ACP agent named `devin` on `PATH` only for that recording. It SHALL show a prompt, a tool call with a diff and its permission, and the answer. The completeness check SHALL require it.

#### Scenario: Generated with the other demos
- **WHEN** the GIF task runs
- **THEN** `docs/media/addons/devin.gif` is written together with the component GIFs, and the real `devin` is never started

#### Scenario: Missing demo
- **WHEN** `docs/media/addons/devin.gif` is absent
- **THEN** the build fails naming the file and the generation task

#### Scenario: No account or network
- **WHEN** the demo is recorded on a machine where the real Devin is installed and logged in
- **THEN** the scripted agent answers, and the recording uses no Devin account, network or user credential
