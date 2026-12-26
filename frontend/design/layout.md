# Layout

Part of the binding [design system](../design_system.md).

## LAYOUT SYSTEM

### Main Layout

Desktop editor layout:

- left sidebar
- center workspace
- right inspector

Use:
```css
grid-template-columns: 280px minmax(640px, 1fr) 280px;
gap: 16px;
```

Rules:
- panels must never touch
- center workspace must dominate visually
- side panels must feel secondary
- both side panels can be collapsed to a narrow strip with a labeled button; the canvas gets the space
- the editor never scrolls sideways as a whole from a window width of 1280px on
