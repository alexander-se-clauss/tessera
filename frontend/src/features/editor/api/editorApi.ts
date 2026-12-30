import { createApi } from '@reduxjs/toolkit/query/react'
import type {
  AssignMapToGroupRequest,
  EnemyType,
  EnemyTypeRequest,
  EventRequest,
  GameMap,
  MapEvent,
  MapCreateRequest,
  MapGroup,
  MapGroupRequest,
  MapUpdateRequest,
  ObjectType,
  ObjectTypeRequest,
  Project,
  EntryPoint,
  PlayerConfig,
  ProjectRequest,
} from '../model/types'
import type { Equipment } from '../model/equipment'
import type { HudSettings } from '../model/hudSettings'
import type { ProjectSounds, SoundChoice } from '../model/soundCues'
import type { Story } from '../model/story'
import { createApiBaseQuery } from '../../../app/api/apiBaseQuery'

function replaceProject(projects: Project[], saved: Project) {
  const index = projects.findIndex((project) => project.id === saved.id)
  if (index >= 0) projects[index] = saved
}

/** The only API of the editor, with one cache. `tilesets/tilesetApi.ts` and `audio/audioApi.ts` add their endpoints. */
export const editorApi = createApi({
  reducerPath: 'editorApi',
  tagTypes: ['Project', 'Map', 'MapGroup', 'Tileset', 'Event', 'ObjectType', 'EnemyType', 'SourceImage', 'AudioClip'],
  baseQuery: createApiBaseQuery({ baseUrl: '/api' }),
  endpoints: (builder) => ({
    listProjects: builder.query<Project[], void>({
      query: () => '/projects',
      providesTags: (result) =>
        result
          ? [...result.map((project) => ({ type: 'Project' as const, id: project.id })), { type: 'Project', id: 'LIST' }]
          : [{ type: 'Project', id: 'LIST' }],
    }),
    createProject: builder.mutation<Project, ProjectRequest>({
      query: (body) => ({
        url: '/projects',
        method: 'POST',
        body,
      }),
      // The list is reloaded only after all running requests have finished. Until then, the editor would not find the new project.
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        try {
          const { data: project } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listProjects', undefined, (draft) => {
            if (!draft.some((candidate) => candidate.id === project.id)) draft.push(project)
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: [{ type: 'Project', id: 'LIST' }],
    }),
    getProject: builder.query<Project, number>({
      query: (projectId) => `/projects/${projectId}`,
      providesTags: (_result, _error, projectId) => [{ type: 'Project', id: projectId }],
    }),
    updateEntryPoint: builder.mutation<Project, { projectId: number; entryPoint: EntryPoint | null }>({
      query: ({ projectId, entryPoint }) => ({
        url: `/projects/${projectId}/entry-point`,
        ...(entryPoint ? { method: 'PUT', body: entryPoint } : { method: 'DELETE' }),
      }),
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    updatePlayerConfig: builder.mutation<Project, { projectId: number; playerConfig: PlayerConfig }>({
      query: ({ projectId, playerConfig }) => ({
        url: `/projects/${projectId}/player-config`,
        method: 'PUT',
        body: playerConfig,
      }),
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    /** Saves the player and the equipment together, because they refer to each other. */
    updatePlayerSetup: builder.mutation<Project, { projectId: number; playerConfig: PlayerConfig; equipment: Equipment }>({
      query: ({ projectId, ...body }) => ({
        url: `/projects/${projectId}/player-setup`,
        method: 'PUT',
        body,
      }),
      // The preview can start and the dialog can open again before the list is reloaded. Both need the new revision.
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listProjects', undefined, (draft) => replaceProject(draft, saved)))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    /** Null restores the built-in HUD. */
    updateHudSettings: builder.mutation<Project, { projectId: number; hudSettings: HudSettings | null }>({
      query: ({ projectId, hudSettings }) => ({
        url: `/projects/${projectId}/hud-settings`,
        ...(hudSettings ? { method: 'PUT', body: hudSettings } : { method: 'DELETE' }),
      }),
      // As for the player setup, the next dialog and preview must not see the old settings.
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listProjects', undefined, (draft) => replaceProject(draft, saved)))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    /** Replaces the sounds of all cues. */
    updateSounds: builder.mutation<Project, { projectId: number; sounds: ProjectSounds }>({
      query: ({ projectId, sounds }) => ({ url: `/projects/${projectId}/sounds`, method: 'PUT', body: sounds }),
      // As for the player setup, the next dialog and preview must not see the old sounds.
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listProjects', undefined, (draft) => replaceProject(draft, saved)))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    /** Replaces all story phases. */
    updateStory: builder.mutation<Project, { projectId: number; story: Story }>({
      query: ({ projectId, story }) => ({ url: `/projects/${projectId}/story`, method: 'PUT', body: story }),
      // As for the player setup, the next dialog and preview must not see the old story.
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listProjects', undefined, (draft) => replaceProject(draft, saved)))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
      ],
    }),
    deleteProject: builder.mutation<void, number>({
      query: (projectId) => ({
        url: `/projects/${projectId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, projectId) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
        { type: 'Map', id: `PROJECT-${projectId}` },
        { type: 'MapGroup', id: `PROJECT-${projectId}` },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    listMaps: builder.query<GameMap[], number>({
      query: (projectId) => `/projects/${projectId}/maps`,
      providesTags: (result, _error, projectId) =>
        result
          ? [...result.map((map) => ({ type: 'Map' as const, id: map.id })), { type: 'Map', id: `PROJECT-${projectId}` }]
          : [{ type: 'Map', id: `PROJECT-${projectId}` }],
    }),
    createMap: builder.mutation<GameMap, { projectId: number; body: MapCreateRequest }>({
      query: ({ projectId, body }) => ({
        url: `/projects/${projectId}/maps`,
        method: 'POST',
        body,
      }),
      // The list is reloaded only after all running requests have finished. Until then, the editor would open another map.
      async onQueryStarted({ projectId }, { dispatch, queryFulfilled }) {
        try {
          const { data: map } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listMaps', projectId, (draft) => {
            if (!draft.some((candidate) => candidate.id === map.id)) draft.push(map)
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'Map', id: `PROJECT-${projectId}` }],
    }),
    getMap: builder.query<GameMap, number>({
      query: (mapId) => `/maps/${mapId}`,
      providesTags: (_result, _error, mapId) => [{ type: 'Map', id: mapId }],
    }),
    updateMap: builder.mutation<GameMap, { mapId: number; body: MapUpdateRequest }>({
      query: ({ mapId, body }) => ({
        url: `/maps/${mapId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_result, _error, { mapId }) => [{ type: 'Map', id: mapId }],
    }),
    deleteMap: builder.mutation<void, { mapId: number; projectId: number }>({
      query: ({ mapId }) => ({
        url: `/maps/${mapId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { mapId, projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
        { type: 'Map', id: mapId },
        { type: 'Map', id: `PROJECT-${projectId}` },
        { type: 'Event', id: `MAP-${mapId}` },
      ],
    }),
    assignMapToGroup: builder.mutation<GameMap, { mapId: number; projectId: number; body: AssignMapToGroupRequest }>({
      query: ({ mapId, body }) => ({
        url: `/maps/${mapId}/group`,
        method: 'PUT',
        body,
      }),
      async onQueryStarted({ mapId, projectId, body }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          editorApi.util.updateQueryData('listMaps', projectId, (draft) => {
            const map = draft.find((m) => m.id === mapId)
            if (map) {
              map.mapGroupId = body.mapGroupId
              map.gridCol = body.gridCol
              map.gridRow = body.gridRow
            }
          }),
        )
        try {
          await queryFulfilled
        } catch {
          patch.undo()
        }
      },
      invalidatesTags: (_result, _error, { mapId, projectId }) => [
        { type: 'Map', id: mapId },
        { type: 'Map', id: `PROJECT-${projectId}` },
      ],
    }),
    updateMapMusic: builder.mutation<GameMap, { mapId: number; projectId: number; music: SoundChoice | null }>({
      query: ({ mapId, music }) => ({ url: `/maps/${mapId}/music`, method: 'PUT', body: { music } }),
      // The next preview must not play the old music.
      async onQueryStarted({ mapId, projectId, music }, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listMaps', projectId, (draft) => {
            const map = draft.find(({ id }) => id === mapId)
            if (map) map.music = music
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { mapId, projectId }) => [
        { type: 'Map', id: mapId },
        { type: 'Map', id: `PROJECT-${projectId}` },
      ],
    }),
    updateMapFightMusic: builder.mutation<GameMap, { mapId: number; projectId: number; fightMusic: SoundChoice | null }>({
      query: ({ mapId, fightMusic }) => ({ url: `/maps/${mapId}/fight-music`, method: 'PUT', body: { music: fightMusic } }),
      // The next preview must not play the old music.
      async onQueryStarted({ mapId, projectId, fightMusic }, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listMaps', projectId, (draft) => {
            const map = draft.find(({ id }) => id === mapId)
            if (map) map.fightMusic = fightMusic
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { mapId, projectId }) => [
        { type: 'Map', id: mapId },
        { type: 'Map', id: `PROJECT-${projectId}` },
      ],
    }),
    listMapGroups: builder.query<MapGroup[], number>({
      query: (projectId) => `/projects/${projectId}/map-groups`,
      providesTags: (result, _error, projectId) =>
        result
          ? [
              ...result.map((g) => ({ type: 'MapGroup' as const, id: g.id })),
              { type: 'MapGroup', id: `PROJECT-${projectId}` },
            ]
          : [{ type: 'MapGroup', id: `PROJECT-${projectId}` }],
    }),
    createMapGroup: builder.mutation<MapGroup, { projectId: number; body: MapGroupRequest }>({
      query: ({ projectId, body }) => ({
        url: `/projects/${projectId}/map-groups`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { projectId }) => [
        { type: 'MapGroup', id: `PROJECT-${projectId}` },
        { type: 'Project', id: projectId },
      ],
    }),
    updateMapGroup: builder.mutation<MapGroup, { groupId: number; projectId: number; body: MapGroupRequest }>({
      query: ({ groupId, body }) => ({
        url: `/map-groups/${groupId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_result, _error, { groupId, projectId }) => [
        { type: 'MapGroup', id: groupId },
        { type: 'MapGroup', id: `PROJECT-${projectId}` },
        { type: 'Project', id: projectId },
      ],
    }),
    updateGroupMusic: builder.mutation<MapGroup, { groupId: number; projectId: number; music: SoundChoice | null }>({
      query: ({ groupId, music }) => ({ url: `/map-groups/${groupId}/music`, method: 'PUT', body: { music } }),
      async onQueryStarted({ groupId, projectId, music }, { dispatch, queryFulfilled }) {
        const patch = dispatch(editorApi.util.updateQueryData('listMapGroups', projectId, (draft) => {
          const group = draft.find(({ id }) => id === groupId)
          if (group) group.music = music
        }))
        try {
          await queryFulfilled
        } catch {
          patch.undo()
        }
      },
      invalidatesTags: (_result, _error, { groupId, projectId }) => [
        { type: 'MapGroup', id: groupId },
        { type: 'MapGroup', id: `PROJECT-${projectId}` },
      ],
    }),
    deleteMapGroup: builder.mutation<void, { groupId: number; projectId: number }>({
      query: ({ groupId }) => ({
        url: `/map-groups/${groupId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { groupId, projectId }) => [
        { type: 'MapGroup', id: groupId },
        { type: 'MapGroup', id: `PROJECT-${projectId}` },
        // The list and every cached map, because the maps of the group are not known here.
        'Map',
        { type: 'Project', id: projectId },
      ],
    }),
    listEvents: builder.query<MapEvent[], number>({
      query: (mapId) => `/maps/${mapId}/events`,
      providesTags: (result, _error, mapId) =>
        result
          ? [...result.map((event) => ({ type: 'Event' as const, id: event.id })), { type: 'Event', id: `MAP-${mapId}` }]
          : [{ type: 'Event', id: `MAP-${mapId}` }],
    }),
    createEvent: builder.mutation<MapEvent, { mapId: number; body: EventRequest }>({
      query: ({ mapId, body }) => ({
        url: `/maps/${mapId}/events`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { mapId }) => [{ type: 'Event', id: `MAP-${mapId}` }],
    }),
    updateEvent: builder.mutation<MapEvent, { eventId: number; mapId: number; body: EventRequest }>({
      query: ({ eventId, body }) => ({
        url: `/events/${eventId}`,
        method: 'PUT',
        body,
      }),
      // Otherwise the event would show its old properties until the list is reloaded.
      async onQueryStarted({ eventId, mapId }, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listEvents', mapId, (draft) => {
            const index = draft.findIndex((event) => event.id === eventId)
            if (index >= 0) draft[index] = saved
          }))
        } catch {
          // `useEventSaves` keeps the change and reports the error.
        }
      },
      invalidatesTags: (_result, _error, { eventId, mapId }) => [
        { type: 'Event', id: eventId },
        { type: 'Event', id: `MAP-${mapId}` },
      ],
    }),
    deleteEvent: builder.mutation<void, { eventId: number; mapId: number }>({
      query: ({ eventId }) => ({
        url: `/events/${eventId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { eventId, mapId }) => [
        { type: 'Event', id: eventId },
        { type: 'Event', id: `MAP-${mapId}` },
      ],
    }),
    listObjectTypes: builder.query<ObjectType[], { projectId: number; tilesetId?: number }>({
      query: ({ projectId, tilesetId }) => {
        const url = `/projects/${projectId}/object-types`
        return tilesetId != null ? `${url}?tilesetId=${tilesetId}` : url
      },
      providesTags: (result, _e, { projectId }) =>
        result
          ? [...result.map((o) => ({ type: 'ObjectType' as const, id: o.id })), { type: 'ObjectType' as const, id: `PROJECT-${projectId}` }]
          : [{ type: 'ObjectType' as const, id: `PROJECT-${projectId}` }],
    }),
    createObjectType: builder.mutation<ObjectType, { projectId: number; body: ObjectTypeRequest }>({
      query: ({ projectId, body }) => ({ url: `/projects/${projectId}/object-types`, method: 'POST', body }),
      invalidatesTags: (_r, _e, { projectId }) => [{ type: 'ObjectType' as const, id: `PROJECT-${projectId}` }],
    }),
    getObjectType: builder.query<ObjectType, string>({
      query: (id) => `/object-types/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'ObjectType' as const, id }],
    }),
    deleteObjectType: builder.mutation<void, { id: string; projectId: number }>({
      query: ({ id }) => ({ url: `/object-types/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, { id, projectId }) => [
        { type: 'ObjectType' as const, id },
        { type: 'ObjectType' as const, id: `PROJECT-${projectId}` },
      ],
    }),
    listEnemyTypes: builder.query<EnemyType[], number>({
      query: (projectId) => `/projects/${projectId}/enemy-types`,
      providesTags: (_result, _error, projectId) => [{ type: 'EnemyType', id: `PROJECT-${projectId}` }],
    }),
    createEnemyType: builder.mutation<EnemyType, { projectId: number; body: EnemyTypeRequest }>({
      query: ({ projectId, body }) => ({ url: `/projects/${projectId}/enemy-types`, method: 'POST', body }),
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'EnemyType', id: `PROJECT-${projectId}` }],
    }),
    updateEnemyType: builder.mutation<EnemyType, { id: string; projectId: number; body: EnemyTypeRequest }>({
      query: ({ id, body }) => ({ url: `/enemy-types/${id}`, method: 'PUT', body }),
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'EnemyType', id: `PROJECT-${projectId}` }],
    }),
    deleteEnemyType: builder.mutation<void, { id: string; projectId: number }>({
      query: ({ id }) => ({ url: `/enemy-types/${id}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'EnemyType', id: `PROJECT-${projectId}` }],
    }),
  }),
})

export const {
  useListProjectsQuery,
  useCreateProjectMutation,
  useGetProjectQuery,
  useUpdateEntryPointMutation,
  useUpdatePlayerConfigMutation,
  useUpdatePlayerSetupMutation,
  useUpdateHudSettingsMutation,
  useUpdateSoundsMutation,
  useUpdateStoryMutation,
  useDeleteProjectMutation,
  useListMapsQuery,
  useCreateMapMutation,
  useGetMapQuery,
  useUpdateMapMutation,
  useDeleteMapMutation,
  useAssignMapToGroupMutation,
  useUpdateMapFightMusicMutation,
  useUpdateMapMusicMutation,
  useUpdateGroupMusicMutation,
  useListMapGroupsQuery,
  useCreateMapGroupMutation,
  useUpdateMapGroupMutation,
  useDeleteMapGroupMutation,
  useListEventsQuery,
  useCreateEventMutation,
  useUpdateEventMutation,
  useDeleteEventMutation,
  useListObjectTypesQuery,
  useCreateObjectTypeMutation,
  useGetObjectTypeQuery,
  useDeleteObjectTypeMutation,
  useListEnemyTypesQuery,
  useCreateEnemyTypeMutation,
  useUpdateEnemyTypeMutation,
  useDeleteEnemyTypeMutation,
} = editorApi
