package tessera.tile.backend.editor.audio;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import tessera.tile.backend.editor.model.AudioClipEntity;
import tessera.tile.backend.editor.model.AudioFormat;
import tessera.tile.backend.editor.model.AudioKind;

public final class AudioDtos {

    static final int MAX_NAME_LENGTH = 120;

    private AudioDtos() {
    }

    public record RenameAudioClipRequest(
            @NotBlank(message = "Name is required.")
            @Size(max = MAX_NAME_LENGTH, message = "Name must be at most 120 characters.")
            String name
    ) {
    }

    /** {@code reference} is what settings store to use this clip. */
    public record AudioClipResponse(
            UUID id, String reference, String name, AudioKind kind, AudioFormat format, long sizeBytes, String audioUrl) {

        static AudioClipResponse of(AudioClipEntity clip) {
            return new AudioClipResponse(clip.getId(), clip.getReference(), clip.getName(), clip.getKind(),
                    clip.getFormat(), clip.getSizeBytes(), clip.getAudioUrl());
        }
    }
}
