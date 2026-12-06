Redesign of the Live2D viewer. Source files and mockups live in Figma. 

Design token export from FIgma: TODO

## Adaptive

Choose the layout using the viewer’s available inline width. Start with the
existing 768px breakpoint (small below 768px, desktop at 768px and above).
Keep the threshold in one place so it can be adjusted after layout review.
Pointer-specific target sizes are defined under Layout.

## Design system

Named Stellar

### Font

MiSans on wiki, system font elsewhere
Noto Sans or MiSans is preferred in mockups (Previously Inter)

No CSS variable, just inherited

| Role | Size | Weight | Use |
| --- | --- | --- | --- |
| Title | 22px | Regular (400) | Dialog titles, including Keyboard shortcuts |
| Heading | 24px | Semibold (600) | Section headings such as Motion group and Background color |

### Colour

#### Base

- Canvas
  - Lowest colour of component/app. Can be OLED black or match site background.
- Base
  - Primary background colour for floating panels and buttons. This should not be layered.
- Surface
  - Colour for cards or buttons on top of Base. 
- Inset
  - Colour for input boxes or other"sunken in" fields on top of base.
- Foreground
  - Colour of icons and text.
- Shadow
  - Shadows. Should roughly match Material 3 elevation.

#### Accents

- Primary
  - Main accent, used sparingly and for important actions like importing a file
- On Primary
  - Icon or text colour on top of primary bg 
- Secondary
  - Used for indicating selection states. Does not have enough contrast for things like text or focus rings: use Primary for these use cases.
- On Secondary
  - Icon or text colour on top of secondary bg

### Elevation
- Level 1 [Floating action buttons, close to content]
  - Blur: 12px
  - Shadow: 0px 2px 1px -1px
- Level 2 [Menus, widgets]
  - Blur: 16px
  - Shadow: 0px 3px 3px -2px
- Level 3 [Main panel]
  - Blur: 20px
  - Shadow: None

### Layout
space is entirely dropped from previous design system.

- Min Touch Target
  - Minimum touch target for most actions and buttons. This needs to hit [WCAG Target Size AAA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced) on touch devices, or other coarse input methods.
  - 44px for a coarse pointer, 36px for a fine pointer
- Min Dense Touch Target
  - Minimum touch target for actions that benefit greatly from high density like tile items. These dimensions meet the [WCAG 2.2 AA size threshold](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
  - 32px for a coarse pointer, 28px for a fine pointer
- Radius Base
  -  Border radius/rounding on most elements
  - Set to 4px for base design
- Radius Panel
  - Border radius/rounding on main/ primary panels
  - Set to 16px for base design, can be lower
- Radius Full
  - Selected buttons, some floating panels rounded panels

### Utility
- Hover Mix
  - Colour mix between bg+fg on hover.
  - Set to 8%
- Active Mix
  - Colour mix between bg+fg on press/activation.
  - Set to 12%
- Focus Ring Colour
  - Outline colour of focus rings
  - Set to Primary, but can be overridden by the user of the component or at the element level
- Focus Ring Width
  - Outline width of focus rings
  - Set to 2px, but can be overridden by the user of the component or at the element level
- Focus Ring Offset
  - Outline offset of focus rings
  - Set to 2px, but can be overridden by the user of the component or at the element level

## Components

These can be registered as seperate Lit components in different files, they just need to retain the prefix of the base viewer. This is also an opportunity to split more things out of the big monolith file. Simpler component just use CSS class. to not need to reimplement accessibility and handling.

### Button

A clickable action. Implemented via CSS classes (e.g.` button`, `button--surface`).

~~In Figma, there is no seperate Icon Button component, however the implementation will have one~~ Outdated, icon button added to mockups with 0 padding and width+height of MinTargetSize

There are also icon buttons, which use classes like `icon-button` or `icon-button--surface`. 
They have the same colour roles as standard buttons.

For toggle/radio buttons, as often seen, that functionality needs to be built into a component

All Buttons use the Hover Mix and Active Mix state transforms and the standard focus ring.

#### Specs (Button)
Width: auto
Height: Min Touch Target

Flexbox: Align items center, justify center

Padding X: 10px
Padding Y: 0
Gap: 10px

Border radius: Radius Base

#### Specs (Icon Button)
Width: Min Touch Target
Height: Min Touch Target

Flexbox: Align items center, justify center

Padding X: 0
Padding Y: 0

Border radius: Radius Base

#### Variants
- Surface
  - Use on top of base backgrounds
  - Background: Surface
  - Content: Foreground
- Base
  - Use on top of Canvas or arbitrary content backgrounds 
  - Background: Base
  - Content: Foreground
- Primary
  - Use extremely spraringly; only one or two should be visilbe on a page at a time.
  - Background: Primary
  - Content: On Primary
- Selected
  - Use when a button is selected/depressed/toggled. Do not use in place of a selected tile button.
  - Background: Secondary
  - Content: On Secondary
  - Border radius: Radius Full
- Text
  - Used when a button has extremely low prominence and is minor.
  - Background: Transparent
  - Content: Foreground

### Tile Grid

Grid of tiles. Uses CSS Grid and has a customizable amount of target columns. 
However, it should scale with the width of the panel and screensize; up and down.
It should also be possible to have each tile be a minimum width, so that label truncation 
happens as little as possible.

#### Specs

2px padding, surface background, radius base
roving tabbing using arrow keys, see https://www.w3.org/WAI/ARIA/apg/patterns/grid/

TODO

### Tile Item

Tile item, for usage inside of Tile Grid. Implemented via Lit component (e.g. `<live2d-viewer--tile>).

All Tile Item use the Hover Mix and Active Mix state transforms and the standard focus ring.

#### Specs
Width: auto
Height: Dense Min Touch Target

Flexbox: Align items center, justify center

Padding X: 8px
Padding Y: 0
Gap: 10px

Border radius: Radius Base

Font size: 0.875rem (14px)

#### Variants
- Default
  - Unselected tile button
  - Background: Transparent
  - Content: Foreground
- Selected
  - Selected tile button
  - Background: Secondary
  - Content: On Secondary

### Field

Field/Text field, for usage inside of a row. Implemented via Lit component (e.g. `<live2d-viewer--field>).

Wrapper around a text or nunber input that adds start and end slots.

#### Specs
Width: auto
Height: Min Touch Target

Flexbox: Align items center, justify start

Padding X: 8px
Padding Y: 0
Gap: 10px

Border radius: Radius Base

#### Construction

Slot for start

<input> in middle with focus delegation and all of that (TODO)

Slot for end

#### Variants
- Default
  - Default
  - Background: Inset
  - Content: Foreground

### Tabs

Tabular navigation with panels and using the scroll snap API for animations.
There's likely something in [modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/SKILL.m) for this to read through at some point for this exact pattern.

Includes the tab row and tab panel, the panel being named slots

#### Specs (Tab bar)

Width: 100% / Fill container
Height: Min Touch Target
Flexbox: Row, no wrap

Padding X: 0
Padding Y: 0
Gap: 0

Background: Base
Content color: Foreground

#### Variants (Tab bar)
- Horizontal
  - Horizontal
  - Flex direction: row
  - Border radius: Radius Panel on top corners, 0 on bottom corners
- Vertical
  - Vertical
  - Flex direction: column
  - Border radius: 0

#### Specs (Tab item)
Horizontal tab bar width: auto
Horizontal tab bar Height: 100%

Vertical tab bar width: 100%
Vertical tab bar Height: 100%
Vertical tab bar Max Height: 72px

Flexbox: justify center items center

Padding X: 0
Padding Y: 0

Border radius: 0

#### Variants (Tab item)
- Default
  - Background: Transparent
  - Content: Foreground
- Selected
  - Background: linear-gradient(180deg, <Primary> 25%, transparent 100%)
  - Content: Foreground]

### Playback bar

Playback controls composed of play button, elapsed-time label, seek slider, duration label, and loop toggle button, inside a floating pill panmel. Defined as `<live2d-viewer--playback-bar>`

See figma for implmentation, some light notes

#### Specs
- Outer container
  - Width: 100%
  - Height: Auto
  - Padding: 8px on all sides
  - Flexbox
- Inner bar
  - Width: 100%;
  - Flexbox: Row, align items center, justify Stretch
  - Padding X: 4px
  - Padding Y: 0
  - Gap: 10px
  - Border radius: Radius Full
  - Background: Base
  - Effects: Elevation 2

#### Composition

Wrapper for padding around screen edges (outer container)

Within it, inner bar

Icon button with Lucide Play button label "Toggle playbac"

14px Medium(500) text stating elapsed time (e.g. 00:11), tabular numbers opentype feature

slider (is this it's own component? or just user agent)

14px Medium(500) text stating total time (e.g. 01:23), tabular numbers opentype feature

### Toggle group

A collection of wrapping toggle buttons that provide an option selection, like a radio group

#### Specs

Flexbox with flex wrapping with 2px gap , likely needs accessibility primitives added?

### List item

In Figma, this is a Item representing a layer in the layers tab, but it is generically implemented here.
They are not interactive, the things within are

#### Specs
- (Base)
  - Width: 100%
  - Height: Min Touch Target
  - Flexbox: justify space between 
  - (Start)
    - Flex grow 1
    - Padding X: 8px
    - Has label within it, this is the `label` property
    - Label can be overridden by slot
  - (End)
    - Padding X: 0
    - Gap: 8px
    - End can be overridden by slot\

#### Variants
- Enabled
  - Nothing changed
- Disabled
  - Opacity: 0.38

### Keyboard shortcuts dialog

Use the implemented [Keyboard shortcuts dialog](src/components/shortcuts-dialog/shortcuts-dialog.ts)
as the behavior reference for the Figma backport ([#126](https://github.com/StellaSoraWiki/l2d-viewer/issues/126)).
Use Title for the dialog title.

- Open from the Keyboard shortcuts button or with Ctrl+/ or Cmd+/ while focus is in the viewer.
- Focus Close when opened with the button and Search shortcuts when opened with the shortcut. Keep keyboard focus inside the open modal. Escape or Close dismisses it, restores focus to the opener, and clears the search for the next opening.
- Group shortcut labels and bindings under Actions and Camera. Search matches labels and bindings. Show “No matching shortcuts” when the results are empty.
- Keep the dialog inside the viewer in compact embeds. Allow results to scroll so users can reach overflow entries.

#### Figma backport review

Compare the default, filtered, and no-results states with the existing dialog.
Include a compact embed and a row with multiple bindings to verify that long
labels and keycaps can wrap without overlap. Check that the title and Close
control remain accessible while scrolling in a compact embed. The
[dialog tests](tests/e2e/shortcuts-dialog.spec.ts) cover these interactions.

Pending review in #126 once the maintainer shares the backport frame or exports
are the dialog dimensions and insets, header and search spacing, group label
typography, and keycap, divider, and empty-state styling. Record any differences
from the existing dialog for a design decision before implementing them.

## Page layout

Use CSS Grid for the shell. Reuse the tabs and playback components across layouts
and keep model and playback state in the viewer. Verify focus order follows
visual order in both arrangements. See [#124](https://github.com/StellaSoraWiki/l2d-viewer/issues/124).

Components in the app layout:

- Action bar
  - Flexbox
  - 13px inline padding
  - justify-content between
  - start and end sections use flexbox with an 8px gap between actions
  - Start section:
    - Upload icon button
  - End Section:
    - Screenshot icon button 
    - Record button
- Playback bar (component)
- Tab bar (aka Nav in figma) component
- Content (tab panel content) component


In the small layout, the vertical Aside has zero padding and zero gap.

```
├── Canvas
└── Aside
    ├── Action bar
    │   ├── Start
    │   │   └── Icon Button
    │   │       └── Icon
    │   │           └── lucide/upload
    │   └── End
    │       ├── Icon Button
    │       │   └── Icon
    │       │       └── lucide/scan-square
    │       └── Button
    │           ├── Icon
    │           │   └── lucide/video
    │           └── Label padding
    │               └── Text
    ├── Playback bar
    │   └── Inner bar
    │       ├── Icon Button
    │       │   └── Icon
    │       │       └── lucide/play
    │       ├── Elapsed time
    │       ├── Slider
    │       ├── Total time
    │       └── Icon Button
    │           └── Icon
    │               └── lucide/repeat
    ├── Nav
    │   ├── Nav Item
    │   │   └── Icon
    │   │       └── lucide/house
    │   ├── Nav Item
    │   │   └── Icon
    │   │       └── lucide/camera
    │   ├── Nav Item
    │   │   └── Icon
    │   │       └── lucide/layers
    │   └── Nav Item
    │       └── Icon
    │           └── lucide/info
    └── Content
```

In the desktop layout, the Playback Bar spans the top and the Aside sits beneath it at the top left.

```
├── Canvas
├── Playback bar
│   └── Inner bar
│       ├── Icon Button
│       │   └── Icon
│       │       └── lucide/play
│       ├── Elapsed time
│       ├── Slider
│       │   ├── Start
│       │   ├── Middle
│       │   └── End
│       ├── Total time
│       └── Icon Button
│           └── Icon
│               └── lucide/repeat
└── Aside (Floating in top left corner, under playback bar)
      ├── Panel (Horizontal flexbox)
      │   ├── Nav
      │   │   ├── Nav Item
      │   │   │   └── Icon
      │   │   │       └── lucide/house
      │   │   ├── Nav Item
      │   │   │   └── Icon
      │   │   │       └── lucide/camera
      │   │   ├── Nav Item
      │   │   │   └── Icon
      │   │   │       └── lucide/layers
      │   │   └── Nav Item
      │   │       └── Icon
      │   │           └── lucide/info
      │   └── Content
      └── action bar
          ├── Start
          │   └── Icon Button
          │       └── Icon
          │           └── lucide/upload
          └── End
              ├── Icon Button
              │   └── Icon
              │       └── lucide/scan-square
              └── Button
                  ├── Icon
                  │   └── lucide/video
                  └── Label padding
                      └── Text
```

## Edition rollout

Keep the edition choice at the viewer layout boundary. Once the first working
December layout is available, place the November 2026 / December 2026 selector
at the bottom of the Feature Flags dialog. Open that dialog from Advanced in
November and About in December. Default to November 2026, persist the choice
in localStorage, and apply changes immediately while preserving the active
model and viewer settings. Show public flags in the dialog, keep internal flags
in code, and exclude URL overrides. Verify both editions and persistence in
Playwright. The dialog mockup, copy, and timing for retiring the December
release flag remain open in [#125](https://github.com/StellaSoraWiki/l2d-viewer/issues/125).

## Utility classes

`elevation-*-shadow`, `elevation-*-blur` apply shadow and blur to the contextually appropiate 
places without hardcoding them into the component