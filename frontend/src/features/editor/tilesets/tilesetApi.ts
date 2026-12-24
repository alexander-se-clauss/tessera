import type { RootState } from '../../../app/store'
import { editorApi } from '../api/editorApi'
import type { SourceImage, Tileset } from '../model/tileset'
import type {
  AssignTileToGroupRequest,
  MoveTileToTilesetGroupRequest,
  RestitchTilesetTileRequest,
  TilesetGroupRequest,
  TilesetRequest,
} from './requests'

/** The endpoints for tilesets and source images. They belong to `editorApi`, so that its cache and its tags include them. */
export const tilesetApi = editorApi.injectEndpoints({
  endpoints: (builder) => ({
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
          dispatch(tilesetApi.util.updateQueryData('listTilesets', projectId, (draft) => {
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
          dispatch(tilesetApi.util.updateQueryData('listTilesets', projectId, (draft) => {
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
          dispatch(tilesetApi.util.updateQueryData('listTilesets', projectId, (draft) => {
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
  }),
})

export const {
  useListTilesetsQuery,
  useCreateTilesetMutation,
  useUpdateTilesetGroupsMutation,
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
} = tilesetApi
