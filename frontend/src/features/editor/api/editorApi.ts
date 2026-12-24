import { createApi } from '@reduxjs/toolkit/query/react'
import type { RootState } from '../../../app/store'
import type {
  AssignTileToGroupRequest,
  AssignMapToGroupRequest,
  EventRequest,
  GameMap,
  MapEvent,
  MapCreateRequest,
  MapGroup,
  MapGroupRequest,
  MapUpdateRequest,
  MoveTileToTilesetGroupRequest,
  ObjectType,
  ObjectTypeRequest,
  Project,
  EntryPoint,
  PlayerConfig,
  ProjectRequest,
  RestitchTilesetTileRequest,
  SourceImage,
  Tileset,
  TilesetGroupRequest,
  TilesetRequest,
} from '../model/types'
import { createApiBaseQuery } from '../../../app/api/apiBaseQuery'

export const editorApi = createApi({
  reducerPath: 'editorApi',
  tagTypes: ['Project', 'Map', 'MapGroup', 'Tileset', 'Event', 'ObjectType', 'SourceImage'],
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
    listTilesets: builder.query<Tileset[], number>({
      query: (projectId) => `/projects/${projectId}/tilesets`,
      providesTags: (result, _error, projectId) =>
        result
          ? [
              ...result.map((tileset) => ({ type: 'Tileset' as const, id: tileset.id })),
              { type: 'Tileset', id: `PROJECT-${projectId}` },
            ]
          : [{ type: 'Tileset', id: `PROJECT-${projectId}` }],
    }),
    createTileset: builder.mutation<Tileset, { projectId: number; body: TilesetRequest }>({
      query: ({ projectId, body }) => ({
        url: `/projects/${projectId}/tilesets`,
        method: 'POST',
        body,
      }),
      // The list is reloaded only after all running requests have finished. Until then, the editor would select another tileset.
      async onQueryStarted({ projectId }, { dispatch, queryFulfilled }) {
        try {
          const { data: tileset } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listTilesets', projectId, (draft) => {
            if (!draft.some((candidate) => candidate.id === tileset.id)) draft.push(tileset)
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'Tileset', id: `PROJECT-${projectId}` }],
    }),
    updateTilesetGroups: builder.mutation<Tileset, { tilesetId: number; projectId: number; groups: Array<Record<string, unknown>> }>({
      query: ({ tilesetId, groups }) => ({
        url: `/tilesets/${tilesetId}/groups`,
        method: 'PUT',
        body: groups,
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    createTilesetGroup: builder.mutation<Tileset, { tilesetId: number; projectId: number; body: TilesetGroupRequest }>({
      query: ({ tilesetId, body }) => ({
        url: `/tilesets/${tilesetId}/groups`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    updateTilesetGroup: builder.mutation<Tileset, { tilesetId: number; groupId: string; projectId: number; body: TilesetGroupRequest }>({
      query: ({ tilesetId, groupId, body }) => ({
        url: `/tilesets/${tilesetId}/groups/${groupId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    deleteTilesetGroup: builder.mutation<Tileset, { tilesetId: number; groupId: string; projectId: number }>({
      query: ({ tilesetId, groupId }) => ({
        url: `/tilesets/${tilesetId}/groups/${groupId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    listSourceImages: builder.query<SourceImage[], number>({
      query: (projectId) => `/projects/${projectId}/source-images`,
      providesTags: (_result, _error, projectId) => [{ type: 'SourceImage', id: projectId }],
    }),
    /** Returns the stored image if the project has the same file already. */
    storeSourceImage: builder.mutation<SourceImage, { projectId: number; file: File }>({
      query: ({ projectId, file }) => {
        const body = new FormData()
        body.append('file', file)
        return { url: `/projects/${projectId}/source-images`, method: 'POST', body }
      },
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'SourceImage', id: projectId }],
    }),
    uploadStateSprite: builder.mutation<
      { composedImageUrl: string; addedTiles: { col: number; row: number }[] },
      Omit<AssignTileToGroupRequest, 'groupId'>
    >({
      query: ({ tilesetId, sourceImage, tile }) => {
        const body = new FormData()
        if (sourceImage) body.append('sourceImage', sourceImage)
        body.append('tiles', JSON.stringify([tile]))
        return { url: `/tilesets/${tilesetId}/tiles`, method: 'POST', body }
      },
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    assignTileToTilesetGroup: builder.mutation<Tileset, AssignTileToGroupRequest>({
      async queryFn({ tilesetId, groupId, sourceImage, tile }, api) {
        const token = (api.getState() as RootState).auth.token
        const formData = new FormData()
        if (sourceImage) formData.append('sourceImage', sourceImage)
        formData.append('tile', JSON.stringify(tile))
        try {
          const response = await fetch(`/api/tilesets/${tilesetId}/groups/${groupId}/tiles`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: formData,
          })
          if (!response.ok) return { error: { status: response.status, data: await response.text() } }
          return { data: (await response.json()) as Tileset }
        } catch (error) {
          return { error: { status: 'FETCH_ERROR', error: error instanceof Error ? error.message : 'Tile assignment failed.' } }
        }
      },
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
      async onQueryStarted({ projectId }, { dispatch, queryFulfilled }) {
        try {
          const { data: updatedTileset } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listTilesets', projectId, (draft) => {
            const index = draft.findIndex((tileset) => tileset.id === updatedTileset.id)
            if (index >= 0) draft[index] = updatedTileset
          }))
        } catch {
          // Refetch invalidation handles failures.
        }
      },
    }),
    restitchTilesetTile: builder.mutation<Tileset, RestitchTilesetTileRequest>({
      async queryFn({ tilesetId, col, row, sourceImage, tile }, api) {
        const token = (api.getState() as RootState).auth.token
        const formData = new FormData()
        if (sourceImage) formData.append('sourceImage', sourceImage)
        formData.append('tile', JSON.stringify(tile))
        try {
          const response = await fetch(`/api/tilesets/${tilesetId}/tiles/${col}/${row}`, {
            method: 'PUT',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: formData,
          })
          if (!response.ok) return { error: { status: response.status, data: await response.text() } }
          return { data: (await response.json()) as Tileset }
        } catch (error) {
          return { error: { status: 'FETCH_ERROR', error: error instanceof Error ? error.message : 'Tile restitch failed.' } }
        }
      },
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
      async onQueryStarted({ projectId }, { dispatch, queryFulfilled }) {
        try {
          const { data: updatedTileset } = await queryFulfilled
          dispatch(editorApi.util.updateQueryData('listTilesets', projectId, (draft) => {
            const index = draft.findIndex((tileset) => tileset.id === updatedTileset.id)
            if (index >= 0) draft[index] = updatedTileset
          }))
        } catch {
          // Refetch invalidation handles failures.
        }
      },
    }),
    removeTileFromTilesetGroup: builder.mutation<Tileset, { tilesetId: number; groupId: string; projectId: number; col: number; row: number }>({
      query: ({ tilesetId, groupId, col, row }) => ({
        url: `/tilesets/${tilesetId}/groups/${groupId}/tiles/${col}/${row}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    moveTileToTilesetGroup: builder.mutation<Tileset, MoveTileToTilesetGroupRequest>({
      query: ({ sourceTilesetId, sourceGroupId, col, row, targetTilesetId, targetGroupId, duplicate }) => ({
        url: `/tilesets/${sourceTilesetId}/groups/${sourceGroupId}/tiles/${col}/${row}/move`,
        method: 'POST',
        body: { targetTilesetId, targetGroupId, duplicate: Boolean(duplicate) },
      }),
      invalidatesTags: (_result, _error, { sourceTilesetId, targetTilesetId, projectId }) => [
        { type: 'Tileset', id: sourceTilesetId },
        { type: 'Tileset', id: targetTilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
      ],
    }),
    getTileset: builder.query<Tileset, number>({
      query: (tilesetId) => `/tilesets/${tilesetId}`,
      providesTags: (_result, _error, tilesetId) => [{ type: 'Tileset', id: tilesetId }],
    }),
    updateTileset: builder.mutation<Tileset, { tilesetId: number; body: TilesetRequest }>({
      query: ({ tilesetId, body }) => ({
        url: `/tilesets/${tilesetId}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_result, _error, { tilesetId }) => [{ type: 'Tileset', id: tilesetId }],
    }),
    deleteTileset: builder.mutation<void, { tilesetId: number; projectId: number }>({
      query: ({ tilesetId }) => ({
        url: `/tilesets/${tilesetId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { tilesetId, projectId }) => [
        { type: 'Project', id: projectId },
        { type: 'Project', id: 'LIST' },
        { type: 'Tileset', id: tilesetId },
        { type: 'Tileset', id: `PROJECT-${projectId}` },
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
  }),
})

export const {
  useListProjectsQuery,
  useCreateProjectMutation,
  useGetProjectQuery,
  useUpdateEntryPointMutation,
  useUpdatePlayerConfigMutation,
  useDeleteProjectMutation,
  useListMapsQuery,
  useCreateMapMutation,
  useGetMapQuery,
  useUpdateMapMutation,
  useDeleteMapMutation,
  useAssignMapToGroupMutation,
  useListMapGroupsQuery,
  useCreateMapGroupMutation,
  useUpdateMapGroupMutation,
  useDeleteMapGroupMutation,
  useListTilesetsQuery,
  useCreateTilesetMutation,
  useUpdateTilesetGroupsMutation,
  useCreateTilesetGroupMutation,
  useUpdateTilesetGroupMutation,
  useDeleteTilesetGroupMutation,
  useListSourceImagesQuery,
  useStoreSourceImageMutation,
  useUploadStateSpriteMutation,
  useAssignTileToTilesetGroupMutation,
  useRestitchTilesetTileMutation,
  useRemoveTileFromTilesetGroupMutation,
  useMoveTileToTilesetGroupMutation,
  useGetTilesetQuery,
  useLazyGetTilesetQuery,
  useUpdateTilesetMutation,
  useDeleteTilesetMutation,
  useListEventsQuery,
  useCreateEventMutation,
  useUpdateEventMutation,
  useDeleteEventMutation,
  useListObjectTypesQuery,
  useCreateObjectTypeMutation,
  useGetObjectTypeQuery,
  useDeleteObjectTypeMutation,
} = editorApi
