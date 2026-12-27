import { Box, Divider, MenuItem, MenuList, Paper } from '@mui/material'
import { useState } from 'react'
import { editorTokens as tok } from '../../../app/theme'

export type MapContextMenuState = {
  mouseX: number
  mouseY: number
  cellX: number
  cellY: number
}

type MapContextMenuProps = {
  menu: MapContextMenuState
  onClose: () => void
  /** Whether the map has a "Test from here" cell. */
  hasTemporaryEntryPoint: boolean
  onSetTemporaryEntryPoint: (x: number, y: number) => void
  onClearTemporaryEntryPoint: () => void
  /** Null where nothing can be erased. */
  onEraseCell: ((x: number, y: number) => void) | null
}

export function MapContextMenu({
  menu,
  onClose,
  hasTemporaryEntryPoint,
  onSetTemporaryEntryPoint,
  onClearTemporaryEntryPoint,
  onEraseCell,
}: MapContextMenuProps) {
  const [focusedBefore] = useState(() => document.activeElement)
  const close = () => {
    // The menu has the focus. Without this, it would be lost.
    if (focusedBefore instanceof HTMLElement) focusedBefore.focus({ preventScroll: true })
    onClose()
  }

  return (
    <>
      <Box
        sx={{ position: 'fixed', inset: 0, zIndex: 9998 }}
        onClick={close}
        onContextMenu={(event) => {
          event.preventDefault()
          close()
        }}
      />
      <Paper
        onContextMenu={(event) => event.preventDefault()}
        sx={{
          position: 'fixed',
          top: menu.mouseY,
          left: menu.mouseX,
          zIndex: 9999,
          minWidth: 180,
          py: 0,
          borderRadius: `${tok.radius.control}px`,
          background: tok.background.menu,
          border: tok.border.strong,
          boxShadow: tok.shadow.menu,
          fontFamily: 'inherit',
        }}
      >
        <MenuList
          autoFocusItem dense aria-label={`Column ${menu.cellX}, row ${menu.cellY}`}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' && event.key !== 'Tab') return
            event.preventDefault()
            close()
          }}
          sx={{ py: 0.5 }}
        >
          <MenuItem
            dense
            onClick={() => {
              onSetTemporaryEntryPoint(menu.cellX, menu.cellY)
              close()
            }}
            sx={{ fontSize: 13, color: 'rgba(220,230,245,0.88)' }}
          >
            Test from here
          </MenuItem>
          {hasTemporaryEntryPoint ? (
            <MenuItem
              dense
              onClick={() => {
                onClearTemporaryEntryPoint()
                close()
              }}
              sx={{ fontSize: 13, color: 'rgba(220,230,245,0.88)' }}
            >
              Clear test position
            </MenuItem>
          ) : null}
          {onEraseCell ? <Divider sx={{ my: 0.5 }} /> : null}
          {onEraseCell ? (
            <MenuItem
              dense
              onClick={() => {
                onEraseCell(menu.cellX, menu.cellY)
                close()
              }}
              sx={{
                fontSize: 13,
                color: '#E24B4A',
                '&:hover': { background: 'rgba(220,50,50,0.10)' },
              }}
            >
              Erase tile
            </MenuItem>
          ) : null}
        </MenuList>
      </Paper>
    </>
  )
}
