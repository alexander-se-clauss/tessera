import { editorTokens as tok, fontStack } from './theme'

/** Styles of the pages outside the editor: landing page, sign-in and registration. */

export const publicPageSx = {
  minHeight: '100vh',
  background: tok.background.page,
  color: tok.text.primary,
  fontFamily: fontStack,
  fontSize: '14px',
}

const focusSx = { '&:focus-visible': { outline: `2px solid ${tok.accent.main}`, outlineOffset: '2px' } }

const buttonSx = {
  borderRadius: `${tok.radius.control}px`,
  padding: '8px 16px',
  fontSize: '14px',
  fontWeight: 600,
  lineHeight: 'normal',
  fontFamily: 'inherit',
  cursor: 'pointer',
  ...focusSx,
}

/** The main action, like "New project" in the project list. Dark text, because white is hard to read on the accent. */
export const primaryActionSx = {
  ...buttonSx,
  background: tok.background.primaryButton,
  border: '1px solid transparent',
  color: 'rgba(0,0,0,0.87)',
  '&:hover': { filter: 'brightness(1.08)' },
}

export const secondaryActionSx = {
  ...buttonSx,
  background: tok.background.soft,
  border: tok.border.default,
  color: tok.text.primary,
  '&:hover': { background: tok.background.hover },
}

export const linkSx = {
  color: tok.accent.main,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
  '&:focus-visible': { outline: `2px solid ${tok.accent.main}`, outlineOffset: 4 },
}
