# Tokens

Part of the binding [design system](../design_system.md).

## SPACING SYSTEM

Use only these spacing values:

```text
4
8
12
16
24
32
48
56
```

Rules:
- control spacing: 8–12
- section spacing: 32
- major panel spacing: 48–56, but 16 between the canvas of the editor and its side panels
- avoid random spacing values

---

## RADIUS SYSTEM

Use only these radii:

```text
8   small controls
10  inputs/buttons
12  rows/chips
16  viewports
22  panels
24  dialogs
999 floating toolbars
```

Never use sharp corners.

---

## TYPOGRAPHY

### Font Stack

Always use:

```css
font-family:
  "Inter",
  "SF Pro Display",
  "Segoe UI",
  sans-serif;
```

Never use:
- monospace for UI
- condensed fonts
- serif fonts

---

### Typography Scale

#### Window/Dialog Title

```css
font-size: 28px;
font-weight: 600;
letter-spacing: -0.02em;
line-height: 1.1;
```

Small dialogs (`maxWidth` `xs` and `sm`) use `font-size: 20px` with the same weight and spacing.

#### Section Labels

```css
font-size: 11px;
font-weight: 650;
letter-spacing: 0.10em;
text-transform: uppercase;
color: rgba(220,230,245,0.42);
```

#### Body Text

```css
font-size: 14px;
font-weight: 400;
line-height: 1.5;
color: rgba(240,245,255,0.92);
```

#### Metadata

```css
font-size: 12px;
color: rgba(220,230,245,0.45);
```

Never overuse bold text.

---

## COLOR SYSTEM

### Background Gradient

Always use atmospheric layered gradients.

Preferred:

```css
background:
  radial-gradient(circle at 50% 20%, rgba(67,96,140,0.16), transparent 34%),
  radial-gradient(circle at 80% 10%, rgba(60,120,220,0.08), transparent 28%),
  linear-gradient(180deg, #151b23 0%, #10161d 45%, #0c1117 100%);
```

Never use:
- flat gray backgrounds
- pure black backgrounds
- high contrast blocks

---

### Surface Colors

#### Primary Surface

```css
background: rgba(18,24,32,0.72);
backdrop-filter: blur(14px);
```

#### Secondary Surface

```css
background: rgba(255,255,255,0.035);
```

#### Hover Surface

```css
background: rgba(255,255,255,0.055);
```

---

## TEXT COLORS

### Primary

```css
color: rgba(240,245,255,0.92);
```

### Secondary

```css
color: rgba(220,230,245,0.72);
```

### Muted

```css
color: rgba(220,230,245,0.42);
```

---

## ACCENT COLOR

Use one accent only.

Primary accent blue:

```css
##5d9eff
```

Blue means:
- selected
- active
- focused
- editable

Do not introduce competing accent colors.

---

## BORDER RULES

Borders are last resort.

Before adding a border ask:
"Can spacing/shadow solve this instead?"

Preferred border:

```css
border: 1px solid rgba(255,255,255,0.05);
```

Never use:
- thick borders
- bright outlines
- hard separators
- visible panel frames

Most panels should rely on:
- spacing
- shadows
- gradients
- blur

NOT borders.

---

## SHADOW SYSTEM

### Floating Panels

```css
box-shadow:
  0 20px 60px rgba(0,0,0,0.30);
```

### Floating Toolbar

```css
box-shadow:
  0 16px 45px rgba(0,0,0,0.42),
  inset 0 1px 0 rgba(255,255,255,0.05);
```

### Canvas Viewport

```css
box-shadow:
  0 24px 70px rgba(0,0,0,0.45);
```

Never use:
- small weak shadows
- hard drop shadows
- multiple stacked card shadows
