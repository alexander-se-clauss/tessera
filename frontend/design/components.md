# Components

Part of the binding [design system](../design_system.md).

## TOOLBAR RULES

Toolbars must float.

Never attach toolbars directly to edges.

Toolbar style:

```css
background:
  linear-gradient(
    180deg,
    rgba(34,42,54,0.82),
    rgba(22,28,38,0.72)
  );

backdrop-filter: blur(18px);

border:
  1px solid rgba(255,255,255,0.07);

border-radius: 999px;
padding: 8px 10px;
```

Toolbar buttons:
- size: 34px
- radius: 10px
- icon-first
- compact
- subtle hover states

Active button:

```css
background: rgba(93,158,255,0.22);
border: 1px solid rgba(93,158,255,0.35);
```

Never use:
- segmented toolbar borders
- visible separators
- boxed toolbar groups

---

## TOOLTIP RULES

- A control with a keyboard shortcut shows it in its tooltip, after the action: `Close (Esc)`, `Play (F10)`.
- Show a shortcut only while it works. A control without a shortcut gets no hint.
- The accessible name of the control stays without the shortcut (`describeChild`).
- Tips on how to use a direct manipulation, such as dragging an area, are the tooltip of a help button, which also shows on focus.

---

## SIDEBAR RULES

Sidebar must visually recede.

Never:
- render sidebar as a strong card
- use strong outer border
- use bright background

Sidebar should feel integrated into workspace.

Preferred:
```css
background: transparent;
border: none;
```

---

### Sidebar Rows

Inactive:

```css
background: rgba(255,255,255,0.025);
border: 1px solid rgba(255,255,255,0.035);
```

Active:

```css
background:
  linear-gradient(
    90deg,
    rgba(93,158,255,0.20),
    rgba(93,158,255,0.08)
  );

border:
  1px solid rgba(93,158,255,0.28);
```

Never use:
- hard active outlines
- giant selected cards

### Sidebar Tree

- A group header has the name in `font-weight: 600` and, while inactive, `background: rgba(255,255,255,0.055)`.
- Its children are normal sidebar rows, inset along a guide line (`1px solid rgba(255,255,255,0.09)`) that ends with the group.
- `16px` between groups, `4px` between rows.
- The header of rows without a group has no background, and these rows are not inset.

Every tree uses `TreeRow` and `TreeBranch` (`components/TreeRow.tsx`), such as the project explorer and the steps of a dialog. The view decides what is open and selected.

- The arrow is a button of its own with a name, such as "Collapse Overworld". Only a header that opens nothing itself is one button.
- Buttons with another action are beside the row, never inside.
- Each further level moves `8px` to the right, up to level 4.
- A row that only leads to another one has no arrow and is never selected.
- Names are cut with "…". Texts that have to be read, such as steps of a dialog, wrap.

---

## INSPECTOR RULES

Inspector should feel:
- compact
- assistive
- tool-like

Never:
- giant forms
- stacked settings cards
- card-in-card layouts

Inspector panel:

```css
background:
  linear-gradient(
    180deg,
    rgba(24,31,42,0.70),
    rgba(15,20,28,0.66)
  );

backdrop-filter: blur(14px);

border:
  1px solid rgba(255,255,255,0.04);

border-radius: 22px;

padding: 28px 26px;
```

Use spacing between sections instead of separators.

### Inspector Groups

Related settings are a group (`components/InspectorGroup.tsx`) inside the inspector panel, without a card of its own.

- The header is a button with a chevron and a section label. It tells whether the group is open (`aria-expanded`).
- Groups start open if all of them fit without scrolling. Otherwise only the most used one is open.
- A closed group shows a short summary, such as "8 × 6 px", and a mark (`components/ProblemMark.tsx`) if something in it needs attention.
- If saving finds an error in a closed group, open the group and move the focus to the field.
- Show only groups that apply to the current selection.
- Rows have the label on the left and the field on the right. Short values that belong together, such as X and Y, share a row.
- A section without a selection is one line with a short hint (`InspectorHeader`), not an open section.
- Do not tell what the map already marks. The position of a selection that cannot be changed is only shown while it is scrolled out of view (`hooks/useIsCellInView.ts`).
- Rarely used and destructive actions are in a menu in the header (`components/OptionsMenu.tsx`). If one needs a confirmation, its entry changes to the question, and the second click does it.

---

## CANVAS RULES

Canvas is the primary focus.

Never:
- trap canvas in thick frames
- over-border the workspace
- clutter around the viewport

Canvas viewport:

```css
background:
  radial-gradient(
    circle at center,
    rgba(255,255,255,0.04),
    transparent 60%
  ),
  rgba(4,8,12,0.45);

border-radius: 16px;

box-shadow:
  0 24px 70px rgba(0,0,0,0.45);
```

Sprite rendering:
```css
image-rendering: pixelated;
```

---

## INPUT RULES

Inputs must feel compact and tool-like.

Never:
- oversized mobile inputs
- default browser number steppers
- giant outlined Material fields

### Where input styles belong

The look of every text, number and select field is in the MUI theme (`src/app/theme.ts`): values in `editorTokens.input`, defaults and states in `components`. Changing it there changes all fields.

| Property | Value |
|---|---|
| Height with one line | `36px` |
| Text | `14px`, label above a value `11px` |
| Background | `rgba(255,255,255,0.035)` |
| Border | `1px solid rgba(255,255,255,0.07)`, radius `10px` |
| Focus | accent border with a soft ring of `3px` |
| Error | border, label and helper text in the error color |

- Use `TextField` for text and numbers, and `TextField select` for a choice. It connects label, helper text and error with the field. Do not build it from `FormControl`, `InputLabel` and `Select`, and do not use a plain `<input>`. A select without a visible label can be a `Select` with an accessible name.
- Do not set `variant` or `size`. The theme does.
- Show a wrong value with `error` and `helperText`, not with colors.
- Rows with the label on the left use the fields from `components/actor-settings/SettingFields.tsx`.
- `Checkbox`, `Switch`, `Slider`, `FormControlLabel` and `ToggleButton` have their look in the theme, too.
- `sx` on a field is only for its place in the layout: width, flex and margin.
- Leave at least `12px` between rows of fields with a label on the border, and `8px` between rows with the label on the left.

### Exceptions

A different look is justified only if the shared one does not work at that place, not because it looks better there. If the reason applies to more than one place, change the theme instead. Write the reason in a comment at the component, and list it here:

- `components/palette/TilesetSelector.tsx` has no frame. It is part of the tab bar, which is only as high as a field, and looks like the tabs beside it.

`npm run test:browser` compares the rendered fields. See [Testing](../../docs/development/testing.md#browser-tests).

---

## PICTURE AND LABEL RULES

A name or an amount of something that has a picture in the game is shown with that picture: in lists, in open and closed selects, in summaries and inside of texts.

- Use the graphics of the project first: its HUD icons, item icons, sprites and tiles. Without one, use the icon of the type. Without that, show only the text.
- `components/IconLabel.tsx` puts the picture in front of the name. `InlineIcon` does it inside of a text. Both hide the picture from screen readers, because the name says the same.
- The picture comes from `GameItemIcon`, `HudIcon`, `TilePicture`, `EventTypeIcon` or `actor-settings/SpriteLabel.tsx`. Do not draw a second version of it.
- A sprite is shown with its front-facing idle frame (`previewFrame` of `toSpriteOption`), not animated.
- Sizes: `24px` in rows and fields, `20px` for tiles in a field with a label on the border, `16px` in small text, `40px` in the lists that open an asset.
- The space of a missing picture stays free in lists, so that the names are aligned. A long name is shortened, the picture is not.
- No pictures for menu commands, for settings without a visual (conditions, movement, reset), beside a large preview of the same thing, and in texts that the user writes.

---

## ANIMATION EDITOR RULES

Animations are sequences.
Not lists of forms.

Never:
- stacked frame cards
- repeated duration labels
- repeated offset controls

Always use:
- horizontal frame timeline
- compact thumbnails
- shared selected-frame editing

---

### Timeline Structure

```text
[Play] [Frame] [Frame] [Frame] [+]
```

Rules:
- horizontal scroll only
- no wrapping
- compact layout
- timeline should scale to many frames

---

### Timeline Frames

```css
width: 48px;
height: 48px;

border-radius: 10px;

background:
  rgba(255,255,255,0.035);

border:
  1px solid rgba(255,255,255,0.06);
```

Selected frame:

```css
border:
  2px solid #5d9eff;

box-shadow:
  0 0 0 3px rgba(93,158,255,0.14),
  0 8px 20px rgba(0,0,0,0.28);

background:
  rgba(93,158,255,0.10);
```

---

## SCROLLBAR RULES

Scrollbars must be hidden or extremely subtle.

Preferred:

```css
::-webkit-scrollbar {
  width: 4px;
  height: 4px;
}

::-webkit-scrollbar-thumb {
  background: rgba(255,255,255,0.12);
  border-radius: 999px;
}
```

Never use:
- thick default scrollbars
- bright scrollbar tracks

---

## MODAL RULES

Modal/dialog shell:

```css
border-radius: 24px;

border:
  1px solid rgba(255,255,255,0.06);

box-shadow:
  0 30px 100px rgba(0,0,0,0.55),
  inset 0 1px 0 rgba(255,255,255,0.04);
```

Every editor dialog uses `components/AppDialog.tsx`, which has this shell, the title, the close button and the row of buttons.

Large dialogs with settings and a preview or a list, such as "Configure Enemies" and "Edit destination":
- The paper is `min(1200px, calc(100vw - 48px))` wide and `min(720px, 90vh)` high.
- The content is a grid of panels with `16px` between them. Panels use `panelSx` (`components/actor-settings/panelStyles.ts`) and scroll on their own.
- Settings are rows from `components/actor-settings/SettingFields.tsx` under section labels, in the order in which the user decides.
- The preview is the main focus. It has the canvas viewport style, no panel around it, and takes the space that the panels leave.
- The rounded corners belong to a frame around the scroll area, not to the content. So they are the same for every size of the content.

Buttons of small dialogs (`maxWidth` `xs` and `sm`):
- All buttons are at the right end. The main action is the last one, with "Cancel" directly before it.
- Only an additional action, such as "Delete" in the map properties, is at the left end.

Never:
- strong header/footer separators
- visible outer blue outlines
- flat dialog backgrounds
