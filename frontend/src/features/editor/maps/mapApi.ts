import { editorApi } from '../api/editorApi'
import type { SoundChoice } from '../model/soundCues'
import type { GameMap } from '../model/types'
import type { AssignMapToGroupRequest, MapCreateRequest, MapUpdateRequest } from './requests'

/** The endpoints for maps. They belong to `editorApi`, so that its cache and its tags include them. */
export const mapApi = editorApi.injectEndpoints({
  endpoints: (builder) => ({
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
          dispatch(mapApi.util.updateQueryData('listMaps', projectId, (draft) => {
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
          mapApi.util.updateQueryData('listMaps', projectId, (draft) => {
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
          dispatch(mapApi.util.updateQueryData('listMaps', projectId, (draft) => {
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
          dispatch(mapApi.util.updateQueryData('listMaps', projectId, (draft) => {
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
  }),
})

export const {
  useListMapsQuery,
  useCreateMapMutation,
  useGetMapQuery,
  useUpdateMapMutation,
  useDeleteMapMutation,
  useAssignMapToGroupMutation,
  useUpdateMapFightMusicMutation,
  useUpdateMapMusicMutation,
} = mapApi
