import { Box, MenuItem, TextField, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import { useEffect, useMemo, useState } from 'react'
import type {
  MapEvent,
  MapObject,
  MovementPattern,
  ObjectInstanceProperties,
  ObjectInteraction,
  ObjectStateDef,
  ObjectType,
  PlacedEnemy,
  PushDirections,
  Tileset,
} from '../model/types'
import { ObjectTypeThumbnail } from '../components/ObjectTypeThumbnail'
import { ItemTypeLabel } from '../components/GameItemIcon'
import { IconLabel } from '../components/IconLabel'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { PlacementDrops } from '../components/PlacementDrops'
import { PlacementReset } from '../components/PlacementReset'
import { ResetBehaviorField } from '../components/ResetBehaviorField'
import { StatePicture, TilePicture } from '../components/TilePicture'
import { isDestructible } from '../model/contactReactions'
import { tileResetBehavior } from '../model/resetBehavior'
import { GAMEPLAY_ITEM_OPTIONS, itemHasAmount, itemKind } from '../model/gameplayItems'
import { transitionRuleOf } from '../model/objectTransitions'
import { withoutDefaults } from '../model/phases'
import { sectionLabelSx } from './objectInspectorStyles'
import { ObjectStateSummary } from './ObjectStateSummary'
import { ObjectTransitionRules } from './ObjectTransitionRules'
import { ObjectTriggerControls } from './ObjectTriggerControls'

type ObjectInstanceEditorProps = {
  object: MapObject | null
  objectType: ObjectType | null
  tilesets: Tileset[]
  mapObjects?: MapObject[]
  mapEvents?: MapEvent[]
  mapEnemies?: PlacedEnemy[]
  projectItems: ProjectItems
  hideHeader?: boolean
  /** Opens the tile of the object in the tileset dialog. */
  onEditTile: (objectType: ObjectType) => void
  /** Leaves out default values that the user did not change, because a phase stores every difference. */
  omitsDefaults?: boolean
  onUpdate: (objectId: string, updates: Partial<MapObject>) => void
}

type InteractionKind = 'none' | 'collect' | 'talk' | 'toggle_state' | 'trigger'
type MovementKind = 'fixed' | MovementPattern

export function ObjectInstanceEditor({ object, objectType, tilesets, mapObjects = [], mapEvents = [], mapEnemies = [], projectItems, hideHeader = false, omitsDefaults = false, onEditTile, onUpdate }: ObjectInstanceEditorProps) {
  const initial = useMemo(
    () => object && objectType ? normalizeProperties(object, objectType) : null,
    [object, objectType],
  )
  const [draft, setDraft] = useState<ObjectInstanceProperties | null>(initial)

  useEffect(() => {
    setDraft(initial)
  }, [initial])

  if (!object || !objectType || !draft) {
    return <DisabledShell />
  }

  const tileset = tilesets.find(({ id }) => id === objectType.tilesetId)
  const states = objectType.config.states ?? []
  const visualStateOptions = states.map(({ name, tileIndex }) => (
    <MenuItem key={name} value={name}><IconLabel icon={<TilePicture tileset={tileset} tileIndex={tileIndex} size={20} />} size={20}>{name}</IconLabel></MenuItem>
  ))
  const solidValue = draft.solidOverride ?? objectType.config.defaultSolid
  const movementKind: MovementKind = draft.movement?.pattern ?? 'fixed'
  const interactionKind: InteractionKind = draft.interaction?.type ?? 'none'
  const { lootType, itemId } = (draft.interaction ?? {}) as Record<string, unknown>
  const loot = { itemType: String(lootType ?? 'rupee'), itemId: itemId ? String(itemId) : undefined }

  const isStateful = Boolean(objectType.config.isStateful)
  const stateDefs: ObjectStateDef[] = objectType.config.stateDefs ?? []
  const stateTransitions = objectType.config.stateTransitions ?? []
  const hasStates = isStateful && stateDefs.length > 0
  const isPushable = movementKind === 'push_once' || movementKind === 'push_infinite'
  const { contactReactions } = objectType.config
  const canBeDestroyed = contactReactions != null && isDestructible(contactReactions)
  // Only these objects can change in the preview. A saved behavior is always shown.
  const canReset = hasStates || isPushable || draft.interaction != null || draft.listener != null || canBeDestroyed || (contactReactions?.responses.length ?? 0) > 0 || (draft.resetBehavior ?? 'never') !== 'never'
  const pushDirections: PushDirections = draft.pushDirections ?? { up: true, down: true, left: true, right: true }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {!hideHeader && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <ObjectTypeThumbnail objectType={objectType} tilesets={tilesets} size={46} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 500, color: '#d6dee8', lineHeight: 1.3 }} noWrap>
              {objectType.name}
            </Typography>
            <Typography sx={{ fontSize: 13, color: '#667383', mt: 0.25 }}>
              col {object.x}, row {object.y}
            </Typography>
          </Box>
        </Box>
      )}

      {states.length > 0 ? (
        <TextField
          select label="Visual state" fullWidth
          value={draft.currentState ?? ''}
          onChange={(event) => updateProperties({ ...draft, currentState: event.target.value || null })}
        >
          {visualStateOptions}
        </TextField>
      ) : null}

      {/* Collision. Objects with states follow their current state. */}
      {!hasStates ? (
        <Box>
          <Typography sx={sectionLabelSx}>Collision</Typography>
          <CollisionToggle
            value={solidValue ? 'solid' : 'passable'}
            onChange={(option) => updateProperties({ ...draft, solidOverride: option === 'solid' })}
          />
          {(draft.solidOverride === null || draft.solidOverride === undefined) && (
            <Typography sx={{ mt: 0.5, fontSize: 11, color: '#667383' }}>Default from tile</Typography>
          )}
        </Box>
      ) : null}

      {/* State — stateful objects only */}
      {hasStates ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography sx={sectionLabelSx}>State</Typography>
          <TextField
            select label="Initial state" fullWidth
            value={draft.initialStateId ?? stateDefs[0]?.id ?? ''}
            onChange={(event) => updateProperties({ ...draft, initialStateId: event.target.value, currentState: event.target.value })}
          >
            {stateDefs.map((state) => <MenuItem key={state.id} value={state.id}><IconLabel icon={<StatePicture state={state} tileset={tileset} />} size={20}>{state.name}</IconLabel></MenuItem>)}
          </TextField>
          <ObjectStateSummary stateDefs={stateDefs} tileset={tileset} hasTransitions={stateTransitions.length > 0} onEdit={() => onEditTile(objectType)} />
        </Box>
      ) : null}

      {hasStates && stateTransitions.length > 0 ? (
        <ObjectTransitionRules
          stateDefs={stateDefs}
          tileset={tileset}
          transitions={stateTransitions}
          draft={draft}
          isPushable={isPushable}
          projectItems={projectItems}
          onChange={updateProperties}
        />
      ) : null}

      <ObjectTriggerControls
        objectId={object.id}
        draft={draft}
        mapObjects={mapObjects}
        mapEvents={mapEvents}
        mapEnemies={mapEnemies}
        isPushable={isPushable}
        stateDefs={hasStates ? stateDefs : []}
        tileset={tileset}
        hasTriggerTransitions={stateTransitions.some(({ id }) => transitionRuleOf(draft, id)?.condition === 'on_trigger')}
        onChange={updateProperties}
      />

      {canReset ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography sx={sectionLabelSx}>Reset</Typography>
          {canBeDestroyed
            ? <PlacementReset tileDefault={tileResetBehavior(contactReactions)} own={draft.resetOverride} onChange={(resetOverride) => updateProperties({ ...draft, resetOverride })} />
            : <ResetBehaviorField value={draft.resetBehavior ?? 'never'} onChange={(resetBehavior) => updateProperties({ ...draft, resetBehavior })} />}
        </Box>
      ) : null}

      {/* What it leaves when it is destroyed. The loot of a chest is an interaction. */}
      {canBeDestroyed || draft.drops != null ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography sx={sectionLabelSx}>Drops</Typography>
          <PlacementDrops key={object.id} defaults={objectType.config.drops} source="the tile" own={draft.drops} onChange={(drops) => updateProperties({ ...draft, drops: drops ?? undefined })} />
          {!canBeDestroyed && <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>This has no effect, because the tile is not destructible.</Typography>}
        </Box>
      ) : null}

      {/* Movement */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Movement</Typography>
        <TextField select label="Pattern" fullWidth value={movementKind} onChange={(event) => setMovementKind(event.target.value as MovementKind)}>
          <MenuItem value="fixed">Fixed</MenuItem>
          <MenuItem value="push_once">Push once</MenuItem>
          <MenuItem value="push_infinite">Push infinite</MenuItem>
          {/* The preview does not move these objects yet, so only saved values are shown. */}
          {movementKind === 'patrol' && <MenuItem value="patrol">Patrol</MenuItem>}
          {movementKind === 'bounce' && <MenuItem value="bounce">Bounce</MenuItem>}
        </TextField>
        {movementKind === 'patrol' || movementKind === 'bounce' ? (
          <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>The preview does not support this movement yet.</Typography>
        ) : null}
        {isPushable ? (
          <Box>
            <Typography sx={sectionLabelSx}>Push direction</Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {([
                { key: 'left' as const, icon: <ArrowBackIcon sx={{ fontSize: 14 }} /> },
                { key: 'up' as const, icon: <ArrowUpwardIcon sx={{ fontSize: 14 }} /> },
                { key: 'down' as const, icon: <ArrowDownwardIcon sx={{ fontSize: 14 }} /> },
                { key: 'right' as const, icon: <ArrowForwardIcon sx={{ fontSize: 14 }} /> },
              ]).map(({ key, icon }) => {
                const active = pushDirections[key]
                return (
                  <Box
                    key={key}
                    component="button"
                    onClick={() => updateProperties({ ...draft, pushDirections: { ...pushDirections, [key]: !active } })}
                    sx={{
                      flex: 1,
                      height: 36,
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: active ? 'rgba(55,138,221,0.45)' : 'rgba(255,255,255,0.09)',
                      bgcolor: active ? 'rgba(55,138,221,0.15)' : 'rgba(0,0,0,0.2)',
                      color: active ? '#378ADD' : '#667383',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background 120ms ease, color 120ms ease',
                      '&:hover': {
                        bgcolor: active ? 'rgba(55,138,221,0.22)' : 'rgba(255,255,255,0.06)',
                        borderColor: active ? 'rgba(55,138,221,0.6)' : 'rgba(255,255,255,0.14)',
                      },
                    }}
                  >
                    {icon}
                  </Box>
                )
              })}
            </Box>
          </Box>
        ) : null}
      </Box>

      {/* Interaction */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Interaction</Typography>
        <TextField select label="Type" fullWidth value={interactionKind} onChange={(event) => setInteractionKind(event.target.value as InteractionKind)}>
          <MenuItem value="none">None</MenuItem>
          <MenuItem value="collect">Collect</MenuItem>
          <MenuItem value="talk">Talk</MenuItem>
          {/* Needs the older visual states. Transitions replaced it. */}
          {(states.length > 0 || interactionKind === 'toggle_state') && <MenuItem value="toggle_state">Toggle state</MenuItem>}
          <MenuItem value="trigger">Trigger</MenuItem>
        </TextField>
        {draft.interaction?.type === 'toggle_state' && states.length > 0 ? (
          <TextField select label="Transitions to" fullWidth value={draft.interaction.targetState ?? ''} onChange={(event) => updateInteraction({ targetState: event.target.value })}>
            {visualStateOptions}
          </TextField>
        ) : null}
        {draft.interaction?.type === 'toggle_state' && states.length === 0 ? (
          <Typography sx={{ fontSize: 12, color: '#8f9baa' }}>This interaction has no effect, because the object has no visual states.</Typography>
        ) : null}
        {draft.interaction?.type === 'collect' ? (
          <>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <TextField select label="Loot" sx={{ flex: 1 }} value={itemKind(loot, projectItems.items)} onChange={(event) => updateInteraction({ lootType: event.target.value, itemId: undefined })}>
                {GAMEPLAY_ITEM_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}><ItemTypeLabel option={option} /></MenuItem>
                ))}
              </TextField>
              {itemHasAmount(loot.itemType) ? (
                <TextField
                  type="number"
                  label="Amount"
                  sx={{ width: 80 }}
                  value={draft.interaction.lootAmount ?? 1}
                  onChange={(event) => updateInteraction({ lootAmount: Math.max(1, Number(event.target.value) || 1) })}
                />
              ) : null}
            </Box>
            <ItemIdField value={loot} projectItems={projectItems} onChange={({ itemType, itemId }) => updateInteraction({ lootType: itemType, itemId })} />
          </>
        ) : null}
        {draft.interaction?.type === 'talk' ? (
          <TextField
            label="Text"
            multiline
            minRows={3}
            maxRows={8}
            value={draft.dialogue ?? ''}
            onChange={(event) => updateProperties({ ...draft, dialogue: event.target.value })}
          />
        ) : null}
        {draft.interaction?.type === 'trigger' ? (
          <TextField label="Fire trigger ID" value={draft.interaction.triggerId ?? ''} onChange={(event) => updateInteraction({ triggerId: event.target.value })} />
        ) : null}
      </Box>
    </Box>
  )

  function updateProperties(next: ObjectInstanceProperties) {
    if (!object) return
    setDraft(next)
    onUpdate(object.id, { properties: omitsDefaults && draft ? withoutDefaults(object.properties, draft, next) : next })
  }

  function setMovementKind(kind: MovementKind) {
    if (!draft) return
    const canBePushed = kind === 'push_once' || kind === 'push_infinite'
    updateProperties({
      ...draft,
      // "On pushed" is only offered for objects that can be pushed.
      ...(!canBePushed && draft.emitter?.condition === 'on_pushed'
        ? { emitter: { ...draft.emitter, condition: hasStates ? 'on_state_change' as const : 'on_touched' as const } }
        : {}),
      movement: kind === 'fixed' ? null : { pattern: kind },
    })
  }

  function setInteractionKind(kind: InteractionKind) {
    if (!draft) return
    updateProperties({
      ...draft,
      // "On loot collected" is only offered for objects with loot.
      ...(kind !== 'collect' && draft.emitter?.condition === 'on_collected'
        ? { emitter: { ...draft.emitter, condition: hasStates ? 'on_state_change' as const : 'on_touched' as const } }
        : {}),
      interaction: kind === 'none' ? null : defaultInteraction(kind),
    })
  }

  function updateInteraction(updates: Record<string, unknown>) {
    if (!draft) return
    updateProperties({ ...draft, interaction: draft.interaction ? { ...draft.interaction, ...updates } as ObjectInteraction : draft.interaction })
  }
}

function CollisionToggle({ value, onChange }: { value: 'solid' | 'passable'; onChange: (v: 'solid' | 'passable') => void }) {
  return (
    <Box sx={{ display: 'flex', bgcolor: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: '6px', p: '3px', gap: '3px' }}>
      {(['solid', 'passable'] as const).map((option) => {
        const active = value === option
        return (
          <Box
            key={option}
            component="button"
            onClick={() => onChange(option)}
            sx={{
              flex: 1,
              py: 0.75,
              borderRadius: '4px',
              fontSize: 12,
              fontWeight: 500,
              lineHeight: 1.4,
              cursor: 'pointer',
              border: 'none',
              outline: 'none',
              userSelect: 'none',
              transition: 'background 120ms ease, color 120ms ease',
              color: active ? '#d6dee8' : '#667383',
              bgcolor: active ? '#1d2b3a' : 'transparent',
              '&:hover': active ? {} : { color: '#9aa6b5', bgcolor: 'rgba(255,255,255,0.04)' },
            }}
          >
            {option === 'solid' ? 'Solid' : 'Passable'}
          </Box>
        )
      })}
    </Box>
  )
}

function DisabledShell() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, opacity: 0.38, pointerEvents: 'none' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <Box sx={{ width: 46, height: 46, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }} />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 16, fontWeight: 500, color: '#d6dee8', lineHeight: 1.3 }}>No selection</Typography>
          <Typography sx={{ fontSize: 13, color: '#667383', mt: 0.25 }}>col --, row --</Typography>
        </Box>
      </Box>
      <Box>
        <Typography sx={sectionLabelSx}>Collision</Typography>
        <CollisionToggle value="passable" onChange={() => {}} />
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Movement</Typography>
        <TextField select label="Pattern" fullWidth value="fixed" onChange={() => {}}>
          <MenuItem value="fixed">Fixed</MenuItem>
        </TextField>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Interaction</Typography>
        <TextField select label="Type" fullWidth value="none" onChange={() => {}}>
          <MenuItem value="none">None</MenuItem>
        </TextField>
      </Box>
    </Box>
  )
}

function normalizeProperties(object: MapObject, objectType: ObjectType): ObjectInstanceProperties {
  const { isStateful, stateDefs = [] } = objectType.config
  const saved = object.properties
  const stateIdOf = (state: string | null | undefined) => stateDefs.find(({ id, name }) => id === state || name === state)?.id
  const initialStateId = saved.initialStateId ?? stateIdOf(saved.currentState) ?? stateDefs[0]?.id
  // The preview starts with the current state, so it must not differ from the initial state shown here.
  const startsWithInitialState = isStateful && stateIdOf(initialStateId) && (saved.currentState == null || stateIdOf(saved.currentState))
  return {
    // Keeps properties without a control, such as the legacy fields "firesTriggerId" and "respondsToTriggerId".
    ...saved,
    objectTypeId: objectType.id,
    currentState: startsWithInitialState
      ? initialStateId
      : saved.currentState ?? (isStateful ? (initialStateId ?? null) : (objectType.config.defaultState ?? null)),
    visible: saved.visible ?? null,
    movement: saved.movement ?? null,
    interaction: saved.interaction ?? null,
    solidOverride: saved.solidOverride ?? null,
    initialStateId,
    resetBehavior: saved.resetBehavior ?? 'never',
  }
}

function defaultInteraction(kind: Exclude<InteractionKind, 'none'>): ObjectInteraction {
  if (kind === 'collect') return { type: 'collect', lootType: 'rupee', lootAmount: 1 }
  if (kind === 'toggle_state') return { type: 'toggle_state' }
  if (kind === 'trigger') return { type: 'trigger', triggerId: '' }
  return { type: 'talk' }
}
