package tessera.tile.backend.editor.audio;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.AfterCommit;
import tessera.tile.backend.editor.AudioClipRepository;
import tessera.tile.backend.editor.EditorAccessService;
import tessera.tile.backend.editor.UsageConflict;
import tessera.tile.backend.editor.audio.AudioDtos.AudioClipResponse;
import tessera.tile.backend.editor.audio.AudioDtos.RenameAudioClipRequest;
import tessera.tile.backend.editor.model.AudioClipEntity;
import tessera.tile.backend.editor.model.AudioFormat;
import tessera.tile.backend.editor.model.AudioKind;
import tessera.tile.backend.editor.model.ProjectEntity;

/** Music and sound effects that creators upload to a project. */
@Service
public class AudioClipService {

    private final AudioClipRepository clips;
    private final AudioStorage storage;
    private final EditorAccessService access;
    private final ObjectProvider<AudioClipReferences> references;

    AudioClipService(
            AudioClipRepository clips,
            AudioStorage storage,
            EditorAccessService access,
            ObjectProvider<AudioClipReferences> references
    ) {
        this.clips = clips;
        this.storage = storage;
        this.access = access;
        this.references = references;
    }

    @Transactional(readOnly = true)
    public List<AudioClipResponse> listClips(Long projectId, String username) {
        access.requireOwnedProject(projectId, username);
        return clips.findByProjectIdOrderByCreatedAtAscIdAsc(projectId).stream().map(AudioClipResponse::of).toList();
    }

    @Transactional
    public AudioClipResponse storeClip(Long projectId, String username, AudioKind kind, MultipartFile file) {
        ProjectEntity project = access.requireOwnedProject(projectId, username);
        if (file.getSize() > kind.maxMegabytes() * 1024L * 1024L) {
            throw new IllegalArgumentException("%s must be at most %d MB."
                    .formatted(kind == AudioKind.MUSIC ? "Music" : "A sound effect", kind.maxMegabytes()));
        }
        byte[] bytes = readBytes(file);
        AudioFormat format = AudioFormatDetector.detect(bytes).orElseThrow(() -> new IllegalArgumentException(
                "The file is not supported. Use an MP3, WAV (PCM, mono or stereo) or Ogg (Vorbis or Opus) file."));
        UUID id = UUID.randomUUID();
        String audioUrl = storage.write(projectId, id, format, bytes);
        deleteAfterRollback(audioUrl);
        return AudioClipResponse.of(clips.save(
                new AudioClipEntity(id, project, clipName(file), kind, format, bytes.length, audioUrl)));
    }

    @Transactional
    public AudioClipResponse renameClip(UUID clipId, String username, RenameAudioClipRequest request) {
        AudioClipEntity clip = requireOwnedClip(clipId, username);
        clip.setName(normalizeName(request.name()));
        return AudioClipResponse.of(clip);
    }

    /** Fails while a setting uses the clip. The file is removed only after the commit. */
    @Transactional
    public void deleteClip(UUID clipId, String username) {
        AudioClipEntity clip = requireOwnedClip(clipId, username);
        List<String> users = references.orderedStream()
                .flatMap(source -> source.usersOf(clip.getProject().getId(), clip.getReference()).stream())
                .toList();
        UsageConflict.requireNoUser(
                users, "\"%s\" is still used here".formatted(clip.getName()), "Choose another sound there first.");
        clips.delete(clip);
        AfterCommit.run(() -> storage.delete(clip.getAudioUrl()));
    }

    private AudioClipEntity requireOwnedClip(UUID clipId, String username) {
        AudioClipEntity clip = clips.findById(clipId)
                .orElseThrow(() -> new NotFoundException("Audio clip was not found."));
        access.requireOwnedProject(clip.getProject().getId(), username);
        return clip;
    }

    private void deleteAfterRollback(String audioUrl) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) storage.delete(audioUrl);
            }
        });
    }

    /** The file name without its extension. */
    private static String clipName(MultipartFile file) {
        String fileName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String name = fileName.replaceFirst("\\.[^.]*$", "").trim();
        if (name.isEmpty()) return "Untitled";
        return name.length() > AudioDtos.MAX_NAME_LENGTH ? name.substring(0, AudioDtos.MAX_NAME_LENGTH).trim() : name;
    }

    private static byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException exception) {
            throw new UncheckedIOException("Failed to read the uploaded audio file.", exception);
        }
    }
}
