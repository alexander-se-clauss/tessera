import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { MapEditorArea } from '../MapEditorArea'

const noop = () => {}

test.each(['background', 'objects', 'events', 'collision'] as const)('%s tab overlays', async activeTab => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  const tileset = makeTileset(PROPS_ID, 'Props', 1)
  const object = makeObject('1', 'tree', 2, 0)
  const map = makeMap(1, 'Map', { width: 5, height: 1, objects: [object] }, {
    collision: [{ x: 3, y: 0, tileIndex: 0, tilesetId: PROPS_ID }],
  })
  await act(() => root.render(
    <MapEditorArea
      activeMap={map} loadState={null} onRetryLoad={noop} maps={[map]} tilesets={[tileset]} activeTab={activeTab} drawMode="select" showGrid
      selectedCell={{ x: 0, y: 0 }} selectedArea={{ start: { x: 1, y: 0 }, end: { x: 0, y: 0 } }}
      hoveredCell={null} selectedObjectId={null} events={[makeEvent(1, 4, 0)]}
      objectTypes={[makeObjectType('tree', 'Tree', 0)]}
      spawnPoint={{ x: 0, y: 0 }} temporaryEntryPoint={{ mapId: 1, x: 1, y: 0 }}
      onCellClick={noop} onCellMouseDown={noop} onCellHover={noop} onCellMouseUp={noop} onCellContextMenu={noop}
    />,
  ))
  const [selected, area, tree, solid, event] = host.querySelectorAll('[data-cx]')
  expect(selected.textContent).toBe('S')
  expect(area.textContent).toBe('T')
  expect(getComputedStyle(selected).outline).toContain('2.5px')
  expect(getComputedStyle(area).outline).toContain('2px')
  expect(tree.firstElementChild?.childElementCount).toBe(activeTab === 'objects' ? 3 : 1)
  expect(solid.childElementCount).toBe(activeTab === 'collision' ? 1 : 0)
  expect(event.childElementCount).toBe(activeTab === 'events' ? 1 : 0)
})
