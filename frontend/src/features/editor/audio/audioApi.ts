import { editorApi } from '../api/editorApi'
import type { AudioClip, AudioKind } from '../model/audioClips'

type ClipRequest = { clipId: string; projectId: number }

/** The endpoints for uploaded clips. They belong to `editorApi`, so that there is one cache. */
export const audioApi = editorApi.injectEndpoints({
  endpoints: (builder) => ({
    listAudioClips: builder.query<AudioClip[], number>({
      query: (projectId) => `/projects/${projectId}/audio-clips`,
      providesTags: (_result, _error, projectId) => [{ type: 'AudioClip', id: projectId }],
    }),
    storeAudioClip: builder.mutation<AudioClip, { projectId: number; kind: AudioKind; file: File }>({
      query: ({ projectId, kind, file }) => {
        const body = new FormData()
        body.append('kind', kind)
        body.append('file', file)
        return { url: `/projects/${projectId}/audio-clips`, method: 'POST', body }
      },
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'AudioClip', id: projectId }],
    }),
    renameAudioClip: builder.mutation<AudioClip, ClipRequest & { name: string }>({
      query: ({ clipId, name }) => ({ url: `/audio-clips/${clipId}`, method: 'PUT', body: { name } }),
      // Otherwise the row would show the old name until the list is reloaded.
      async onQueryStarted({ clipId, projectId }, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled
          dispatch(audioApi.util.updateQueryData('listAudioClips', projectId, (draft) => {
            const index = draft.findIndex(({ id }) => id === clipId)
            if (index >= 0) draft[index] = saved
          }))
        } catch {
          // The dialog reports the error.
        }
      },
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'AudioClip', id: projectId }],
    }),
    deleteAudioClip: builder.mutation<void, ClipRequest>({
      query: ({ clipId }) => ({ url: `/audio-clips/${clipId}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, { projectId }) => [{ type: 'AudioClip', id: projectId }],
    }),
  }),
})

export const {
  useListAudioClipsQuery,
  useStoreAudioClipMutation,
  useRenameAudioClipMutation,
  useDeleteAudioClipMutation,
} = audioApi

/**
 * The clips that the editor page keeps loaded. A subscription of its own would be harmful: RTK Query counts a cached
 * query that is subscribed again as a finished request, and can lose the reload of a list that is still loading.
 */
export const useAudioClips = (projectId: number) => audioApi.endpoints.listAudioClips.useQueryState(projectId)
