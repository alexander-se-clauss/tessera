import type { ProjectQuery } from './ProjectList'
import { Button, Typography } from '@mui/material'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import {
  useCreateMapGroupMutation,
  useCreateMapMutation,
  useCreateProjectMutation,
  useDeleteMapMutation,
  useUpdateEntryPointMutation,
  useUpdateHudSettingsMutation,
  useUpdateSoundsMutation,
  useUpdateStoryMutation,
  useUpdateMapFightMusicMutation,
  useUpdateMapMusicMutation,
  useUpdatePlayerConfigMutation,
  useUpdatePlayerSetupMutation,
} from '../api/editorApi'
import { useCreateTilesetMutation } from '../tilesets'
import { CreateTilesetDialog } from '../assets/components/CreateTilesetDialog'
import { TilesetDialog } from '../assets/components/TilesetDialog'
import { AudioLibraryDialog, ConfigureSoundsDialog } from '../audio'
import { useDialogAction } from '../hooks/useDialogAction'
import type { EditorDialogsState } from '../hooks/useEditorDialogs'
import {
  selectActiveTab,
  setActiveGroupId,
  setActiveMapId,
  setActiveTilesetId,
  setSelectedCell,
  setSelectedEventId,
} from '../model/editorSlice'
import type { LeaveRequest } from '../hooks/useLeaveRequest'
import type { ConflictChoice } from '../hooks/useMapAutosave'
import { STANDARD_MAP_COLUMNS, STANDARD_MAP_ROWS } from '../model/mapConstants'
import type { HudSettings } from '../model/hudSettings'
import type { ProjectSounds, SoundChoice } from '../model/soundCues'
import type { Story } from '../model/story'
import type { EditorTab, EnemyType, EntryPoint, GameMap, MapGroup, MapGroupType, PlayerConfig, Project, Tileset } from '../model/types'
import { ImportSpriteDialog } from '../sprites/components/ImportSpriteDialog'
import { AppDialog } from './AppDialog'
import { ConfigureEnemiesDialog } from './configure-enemies/ConfigureEnemiesDialog'
import { ConfigurePlayerDialog } from './configure-player/ConfigurePlayerDialog'
import { type PlayerSetup, storedPlayer } from './configure-player/playerDraft'
import { tilesetsForTab } from './palette/tiles'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from './dialogButtonStyles'
import { AssetChooserDialog } from './dialogs/AssetChooserDialog'
import { CreateGroupDialog } from './dialogs/CreateGroupDialog'
import { CreateMapDialog } from './dialogs/CreateMapDialog'
import { CreateProjectDialog } from './dialogs/CreateProjectDialog'
import { LeaveEditorDialog } from './dialogs/LeaveEditorDialog'
import { LoadProjectDialog } from './dialogs/LoadProjectDialog'
import { MapConflictDialog } from './dialogs/MapConflictDialog'
import { MapPropertiesDialog } from './dialogs/MapPropertiesDialog'
import { ProjectPropertiesDialog } from './dialogs/ProjectPropertiesDialog'
import { StoryDialog } from './dialogs/StoryDialog'
import { ConfigurePlayerMenuDialog } from './player-menu/ConfigurePlayerMenuDialog'

type EditorDialogsProps = {
  dialogs: EditorDialogsState
  projectQuery: ProjectQuery
  activeProject: Project | null
  activeProjectId: number | null
  maps: GameMap[]
  mapGroups: MapGroup[]
  draftMap: GameMap | null
  tilesets: Tileset[]
  environmentTilesets: Tileset[]
  sprites: Tileset[]
  areSpritesLoaded: boolean
  enemyTypes: EnemyType[]
  activeTilesetId: number | null
  playerConfig: PlayerConfig | null
  /** A map that was changed here and elsewhere. */
  conflictMap: GameMap | null
  resolveConflict: (mapId: number, choice: ConflictChoice) => Promise<void>
  leaveRequest: LeaveRequest | null
  renameMap: (name: string) => Promise<void>
  /** Stays in the open project while a map has a conflict. */
  onOpenProject: (id: number, name: string) => Promise<void>
  onSelectTab: (tab: EditorTab) => void
  /** Called before the active map changes, so that the deleted map is not saved again. */
  onMapDeleted: () => void
  /** Replaces a Game Start that could not be stored before. */
  onEntryPointSaved: () => void
  onPlayerConfigSaved: (config: PlayerConfig, startsPreview: boolean) => void
}

/** Renders all dialogs of the editor and sends their changes to the API. */
export function EditorDialogs({
  dialogs,
  projectQuery,
  activeProject,
  activeProjectId,
  maps,
  mapGroups,
  draftMap,
  tilesets,
  environmentTilesets,
  sprites,
  areSpritesLoaded,
  enemyTypes,
  activeTilesetId,
  playerConfig,
  conflictMap,
  resolveConflict,
  leaveRequest,
  renameMap,
  onOpenProject,
  onSelectTab,
  onMapDeleted,
  onEntryPointSaved,
  onPlayerConfigSaved,
}: EditorDialogsProps) {
  const dispatch = useAppDispatch()
  const activeTab = useAppSelector(selectActiveTab)
  const [createProject, { isLoading: isCreatingProject }] = useCreateProjectMutation()
  const [updateEntryPoint] = useUpdateEntryPointMutation()
  const [updatePlayerConfig] = useUpdatePlayerConfigMutation()
  const [updatePlayerSetup] = useUpdatePlayerSetupMutation()
  const [updateHudSettings, { isLoading: isSavingHud }] = useUpdateHudSettingsMutation()
  const [updateSounds, { isLoading: isSavingSounds }] = useUpdateSoundsMutation()
  const [updateStory, { isLoading: isSavingStory }] = useUpdateStoryMutation()
  const [createMap, { isLoading: isCreatingMap }] = useCreateMapMutation()
  const [deleteMap] = useDeleteMapMutation()
  const [updateMapMusic] = useUpdateMapMusicMutation()
  const [updateMapFightMusic] = useUpdateMapFightMusicMutation()
  const [createMapGroup, { isLoading: isCreatingGroup }] = useCreateMapGroupMutation()
  const [createTileset] = useCreateTilesetMutation()

  const projectAction = useDialogAction(dialogs.isOpen('projectProperties'), 'Could not save the project properties.')
  const playerAction = useDialogAction(dialogs.isOpen('playerConfig'), 'Could not save the player configuration.')
  const hudAction = useDialogAction(dialogs.isOpen('playerMenu'), 'Could not save the player menu.')
  const soundsAction = useDialogAction(dialogs.isOpen('sounds'), 'Could not save the sounds.')
  const storyAction = useDialogAction(dialogs.isOpen('story'), 'Could not save the story.')
  const renameAction = useDialogAction(dialogs.isOpen('mapProperties'), 'Could not save the map properties.')
  const deleteAction = useDialogAction(dialogs.isOpen('deleteMap'), 'Could not delete the map.')

  /** From the list, because the draft can have an older music and group. */
  const listedMap = maps.find(({ id }) => id === draftMap?.id) ?? draftMap
  const createMapGroupId = dialogs.data.createMap?.groupId ?? null
  const editingTileset = dialogs.data.tileset?.editing ?? null
  const playerDialog = dialogs.data.playerConfig
  const enemiesDialog = dialogs.data.enemies
  const editingSprite = dialogs.data.sprite?.editing ?? null

  const handleCreateProject = async (name: string, description: string) => {
    const project = await createProject({ name, description: description || undefined }).unwrap()
    await onOpenProject(project.id, project.name)
  }

  const handleSaveProjectProperties = async (entryPoint: EntryPoint | null) => {
    if (!activeProject) return
    await projectAction.run(async () => {
      await updateEntryPoint({ projectId: activeProject.id, entryPoint }).unwrap()
      onEntryPointSaved()
      dialogs.close('projectProperties')
    })
  }

  const handleSavePlayer = async ({ playerConfig: config, equipment }: PlayerSetup) => {
    if (!activeProject) return
    await playerAction.run(async () => {
      const projectId = activeProject.id
      const saved = await (equipment
        ? updatePlayerSetup({ projectId, playerConfig: config, equipment })
        : updatePlayerConfig({ projectId, playerConfig: config })).unwrap()
      onPlayerConfigSaved(saved.playerConfig ?? config, playerDialog?.startsPreview ?? false)
      dialogs.close('playerConfig')
    })
  }

  const handleSaveHud = async (hudSettings: HudSettings | null) => {
    if (!activeProject) return
    await hudAction.run(async () => {
      await updateHudSettings({ projectId: activeProject.id, hudSettings }).unwrap()
      dialogs.close('playerMenu')
    })
  }

  const handleSaveSounds = async (sounds: ProjectSounds) => {
    if (!activeProject) return
    await soundsAction.run(async () => {
      await updateSounds({ projectId: activeProject.id, sounds }).unwrap()
      dialogs.close('sounds')
    })
  }

  const handleSaveStory = async (story: Story) => {
    if (!activeProject) return
    await storyAction.run(async () => {
      await updateStory({ projectId: activeProject.id, story }).unwrap()
      dialogs.close('story')
    })
  }

  const handleCreateMap = async (name: string) => {
    if (!activeProjectId) return
    const map = await createMap({
      projectId: activeProjectId,
      body: { name, width: STANDARD_MAP_COLUMNS, height: STANDARD_MAP_ROWS, mapGroupId: createMapGroupId ?? undefined },
    }).unwrap()
    if (createMapGroupId != null) {
      dispatch(setActiveMapId(null))
      dispatch(setActiveGroupId(createMapGroupId))
    } else {
      dispatch(setActiveGroupId(null))
      dispatch(setActiveMapId(map.id))
    }
  }

  const handleSaveMapProperties = async (name: string, music: SoundChoice | null, fightMusic: SoundChoice | null) => {
    if (!draftMap || !listedMap) return
    await renameAction.run(async () => {
      await renameMap(name)
      if (music !== listedMap.music) await updateMapMusic({ mapId: listedMap.id, projectId: listedMap.projectId, music }).unwrap()
      if (fightMusic !== listedMap.fightMusic) await updateMapFightMusic({ mapId: listedMap.id, projectId: listedMap.projectId, fightMusic }).unwrap()
      dialogs.close('mapProperties')
    })
  }

  const handleDeleteMap = async () => {
    if (!activeProjectId || !draftMap) return
    await deleteAction.run(async () => {
      await deleteMap({ mapId: draftMap.id, projectId: activeProjectId }).unwrap()
      onMapDeleted()
      dispatch(setActiveMapId(null))
      dispatch(setSelectedCell(null))
      dispatch(setSelectedEventId(null))
      dialogs.close('mapProperties')
      dialogs.close('deleteMap')
    })
  }

  const handleCreateGroup = async (name: string, type: MapGroupType) => {
    if (!activeProjectId) return
    const group = await createMapGroup({
      projectId: activeProjectId,
      body: { name, type, isOverworld: type === 'world' && !mapGroups.some((candidate) => candidate.isOverworld) },
    }).unwrap()
    dispatch(setActiveMapId(null))
    dispatch(setActiveGroupId(group.id))
  }

  const handleCreateTileset = async (body: { name: string; type: 'background' | 'object'; tileWidth: number; tileHeight: number }) => {
    if (!activeProjectId) return
    const tileset = await createTileset({ projectId: activeProjectId, body }).unwrap()
    // A tab only offers its own type of tilesets.
    const fitsTab = tilesetsForTab([tileset], activeTab)?.length !== 0
    if (!fitsTab) onSelectTab(body.type === 'object' ? 'objects' : 'background')
    dispatch(setActiveTilesetId(tileset.id))
    dialogs.open('tileset', { editing: null })
  }

  const contactTags = activeProject?.equipment?.actionSets.map(({ behavior }) => behavior.contactTag)

  return (
    <>
      <CreateMapDialog
        open={dialogs.isOpen('createMap')}
        maps={maps}
        mapGroups={mapGroups}
        isCreating={isCreatingMap}
        targetGroupId={createMapGroupId}
        onClose={() => dialogs.close('createMap')}
        onCreate={handleCreateMap}
      />

      <MapPropertiesDialog
        open={dialogs.isOpen('mapProperties')}
        error={renameAction.error}
        map={draftMap && { ...draftMap, music: listedMap?.music ?? null, fightMusic: listedMap?.fightMusic ?? null }}
        group={mapGroups.find(({ id }) => id === listedMap?.mapGroupId) ?? null}
        projectSounds={activeProject?.sounds ?? {}}
        onClose={() => dialogs.close('mapProperties')}
        onSave={handleSaveMapProperties}
        onDelete={async () => { if (draftMap) dialogs.open('deleteMap') }}
      />

      <AppDialog
        open={dialogs.isOpen('deleteMap')}
        error={deleteAction.error}
        onClose={() => dialogs.close('deleteMap')}
        title="Delete map?"
        maxWidth="xs"
        actions={
          <>
            <Button onClick={() => dialogs.close('deleteMap')} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button color="error" variant="contained" onClick={() => void handleDeleteMap()} sx={dialogPrimaryButtonSx}>
              Delete map
            </Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
          Delete "{draftMap?.name ?? 'this map'}"? This cannot be undone.
        </Typography>
      </AppDialog>

      <MapConflictDialog
        open={dialogs.isOpen('mapConflict') && conflictMap !== null}
        map={conflictMap}
        onClose={() => dialogs.close('mapConflict')}
        onResolve={resolveConflict}
      />

      <LeaveEditorDialog request={leaveRequest} />

      <CreateGroupDialog
        open={dialogs.isOpen('createGroup')}
        isCreating={isCreatingGroup}
        mapGroups={mapGroups}
        onClose={() => dialogs.close('createGroup')}
        onCreate={handleCreateGroup}
      />

      <TilesetDialog
        open={dialogs.isOpen('tileset')}
        isImport={!editingTileset}
        projectId={activeProject?.id ?? 0}
        availableTilesets={tilesets}
        initialTilesetId={editingTileset?.id ?? activeTilesetId}
        initialTileIndex={dialogs.data.tileset?.tileIndex}
        contactTags={contactTags}
        sprites={sprites}
        onClose={() => dialogs.close('tileset')}
      />

      <CreateTilesetDialog
        open={dialogs.isOpen('createTileset')}
        initialType={dialogs.data.createTileset?.type}
        onClose={() => dialogs.close('createTileset')}
        onCreate={handleCreateTileset}
      />

      <ImportSpriteDialog
        open={dialogs.isOpen('sprite')}
        projectId={activeProject?.id ?? 0}
        editingSprite={editingSprite}
        sprites={sprites}
        itemLinks={editingSprite && editingSprite.id === playerConfig?.spriteId ? storedPlayer(playerConfig, activeProject?.equipment) : null}
        enemyTypes={enemyTypes}
        onClose={() => dialogs.close('sprite')}
        onImported={(importedSpriteId) => {
          if (playerDialog) dialogs.open('playerConfig', { ...playerDialog, importedSpriteId })
          if (enemiesDialog) dialogs.open('enemies', { ...enemiesDialog, importedSpriteId })
          dialogs.close('sprite')
        }}
      />

      <AssetChooserDialog
        playerSpriteId={playerConfig?.spriteId}
        open={dialogs.isOpen('assetChooser')}
        assetType={dialogs.data.assetChooser?.assetType ?? null}
        environmentTilesets={environmentTilesets}
        sprites={sprites}
        activeTilesetId={activeTilesetId}
        onClose={() => dialogs.close('assetChooser')}
        onEditTileset={(tileset) => dialogs.open('tileset', { editing: tileset })}
        onEditSprite={(sprite) => dialogs.open('sprite', { editing: sprite })}
      />

      <CreateProjectDialog
        open={dialogs.isOpen('createProject')}
        isCreating={isCreatingProject}
        onClose={() => dialogs.close('createProject')}
        onCreate={handleCreateProject}
      />

      <LoadProjectDialog
        open={dialogs.isOpen('loadProject')}
        projectQuery={projectQuery}
        activeProjectId={activeProjectId}
        onClose={() => dialogs.close('loadProject')}
        onLoad={(id, name) => void onOpenProject(id, name)}
      />

      <ProjectPropertiesDialog
        open={dialogs.isOpen('projectProperties')}
        error={projectAction.error}
        activeProject={activeProject}
        maps={maps}
        onClose={() => dialogs.close('projectProperties')}
        onSave={handleSaveProjectProperties}
      />

      <ConfigurePlayerDialog
        open={dialogs.isOpen('playerConfig')}
        project={{ id: activeProjectId ?? 0, sounds: activeProject?.sounds ?? {} }}
        error={playerAction.error}
        sprites={sprites}
        areSpritesLoaded={areSpritesLoaded}
        importedSpriteId={playerDialog?.importedSpriteId}
        currentConfig={playerConfig}
        equipment={activeProject?.equipment}
        startsPreview={playerDialog?.startsPreview ?? false}
        onImportSprite={() => dialogs.open('sprite', { editing: null })}
        onEditSprite={(sprite) => dialogs.open('sprite', { editing: sprite })}
        onClose={() => dialogs.close('playerConfig')}
        onSave={(setup) => void handleSavePlayer(setup)}
      />

      <ConfigurePlayerMenuDialog
        open={dialogs.isOpen('playerMenu')}
        error={hudAction.error}
        isSaving={isSavingHud}
        settings={activeProject?.hudSettings ?? null}
        sprites={sprites}
        areSpritesLoaded={areSpritesLoaded}
        onClose={() => dialogs.close('playerMenu')}
        onSave={(settings) => void handleSaveHud(settings)}
      />

      {activeProject && (
        <ConfigureSoundsDialog
          key={`sounds-${activeProject.id}`}
          open={dialogs.isOpen('sounds')}
          projectId={activeProject.id}
          sounds={activeProject.sounds}
          error={soundsAction.error}
          isSaving={isSavingSounds}
          onOpenLibrary={() => dialogs.open('audioLibrary')}
          onClose={() => dialogs.close('sounds')}
          onSave={(sounds) => void handleSaveSounds(sounds)}
        />
      )}

      {activeProject && (
        <StoryDialog
          key={`story-${activeProject.id}`}
          open={dialogs.isOpen('story')}
          story={activeProject.story}
          error={storyAction.error}
          isSaving={isSavingStory}
          onClose={() => dialogs.close('story')}
          onSave={(story) => void handleSaveStory(story)}
        />
      )}

      {activeProjectId !== null && (
        <AudioLibraryDialog
          key={`audio-${activeProjectId}`}
          open={dialogs.isOpen('audioLibrary')}
          projectId={activeProjectId}
          onClose={() => dialogs.close('audioLibrary')}
        />
      )}

      {activeProjectId !== null && (
        <ConfigureEnemiesDialog
          key={activeProjectId}
          open={dialogs.isOpen('enemies')}
          project={{ id: activeProjectId, sounds: activeProject?.sounds ?? {} }}
          sprites={sprites}
          areSpritesLoaded={areSpritesLoaded}
          enemyTypeId={enemiesDialog?.enemyTypeId}
          importedSpriteId={enemiesDialog?.importedSpriteId}
          contactTags={contactTags}
        onImportSprite={() => dialogs.open('sprite', { editing: null })}
          onEditSprite={(sprite) => dialogs.open('sprite', { editing: sprite })}
          onClose={() => dialogs.close('enemies')}
        />
      )}
    </>
  )
}
