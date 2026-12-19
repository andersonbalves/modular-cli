## ADDED Requirements

### Requirement: REQ-TUI-17 Scroll area
The package SHALL export `ScrollView`, an area that fills the space its parent gives it, clips what does not fit and shows the end of its content. While active, `pgup` and `pgdown` SHALL move it by one page less one line, never past the top or the bottom. It SHALL contain no protocol or domain logic.

#### Scenario: Shows the end
- **WHEN** a `ScrollView` of 10 rows holds 30 lines
- **THEN** it shows lines 21 to 30

#### Scenario: Page up and back
- **WHEN** the user presses `pgup` and then `pgdown` in that `ScrollView`
- **THEN** it shows lines 12 to 21 and then lines 21 to 30 again

#### Scenario: Top limit
- **WHEN** the user presses `pgup` more times than there are pages
- **THEN** it shows lines 1 to 10

#### Scenario: Inactive
- **WHEN** the `ScrollView` is not active and the user presses `pgup`
- **THEN** it does not scroll

### Requirement: REQ-TUI-18 Scroll position is kept
While a `ScrollView` is scrolled up, content that grows or a change of the area's own height SHALL NOT move the visible lines, and a line SHALL say there is new content below, naming `pgdown`, until the reader reaches the bottom.

#### Scenario: Growth while scrolled up
- **WHEN** 5 lines are appended while the view is scrolled up
- **THEN** the visible lines do not change and a line naming `pgdown` says there is new content below

#### Scenario: Area shrinks while scrolled up
- **WHEN** the area of a `ScrollView` scrolled up loses 2 rows
- **THEN** its first visible line stays the same
