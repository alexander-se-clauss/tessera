# Tessera AI Design System
## v1 — AI-First Implementation Guide

This document defines the exact UI implementation rules for Tessera.

Goal:
- consistent UI generation
- consistent refactoring
- prevent admin/dashboard UI regression
- maintain premium creative-tool appearance

Always follow these rules exactly.

## Required references

Apply the following rules to every UI change. Read the relevant sections before editing.

- [Layout](design/layout.md) covers workspace proportions and panel behavior.
- [Design tokens](design/tokens.md) covers spacing, radii, typography, colors, borders and shadows.
- [Components](design/components.md) covers toolbars, tooltips, sidebars, inspectors, canvas, inputs, pictures beside labels, animation editing, scrollbars and dialogs.

# CORE DESIGN RULES

- Canvas/workspace is always the primary visual focus.
- Sidebars and inspectors must visually recede.
- Never use strong borders.
- Never use nested cards.
- Never use dashboard-style layouts.
- Never use CRUD-style stacked forms.
- Use spacing instead of separators.
- Use gradients, shadows, blur, and tonal contrast for depth.
- Floating controls must use blur and soft shadows.
- Avoid default Material UI appearance everywhere.

---

# DESIGN REFERENCES

Target visual direction:
- Figma
- Rive
- Aseprite
- Linear
- Godot editor
- modern macOS creative tools

Avoid:
- Jira
- Material UI dashboard examples
- admin panels
- analytics UIs
- enterprise CRUD tools

---

# COMPONENT ANTI-PATTERNS

Never use:
- dashboard layouts
- CRUD forms
- nested cards
- giant inspector forms
- strong borders
- thick separators
- default MUI Paper appearance
- default MUI TextField appearance
- stacked animation cards
- visible panel outlines
- dense enterprise spacing
- equal visual weight for all panels

---

# FINAL GOAL

The UI must feel like:
- a premium indie game creation suite
- a focused creative workspace
- a modern desktop editor
- calm and atmospheric
- spatial and immersive
- minimal but powerful

The user should feel:
"I am inside a professional creative tool."

NOT:
"I am configuring data in an admin dashboard."
