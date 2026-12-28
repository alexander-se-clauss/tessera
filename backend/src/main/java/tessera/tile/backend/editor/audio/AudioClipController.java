package tessera.tile.backend.editor.audio;

import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tessera.tile.backend.editor.audio.AudioDtos.AudioClipResponse;
import tessera.tile.backend.editor.audio.AudioDtos.RenameAudioClipRequest;
import tessera.tile.backend.editor.model.AudioKind;

@RestController
@RequestMapping("/api")
public class AudioClipController {

    private final AudioClipService clips;

    AudioClipController(AudioClipService clips) {
        this.clips = clips;
    }

    @GetMapping("/projects/{projectId}/audio-clips")
    public List<AudioClipResponse> listClips(@PathVariable Long projectId, Principal principal) {
        return clips.listClips(projectId, principal.getName());
    }

    @PostMapping(value = "/projects/{projectId}/audio-clips", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public AudioClipResponse storeClip(
            @PathVariable Long projectId,
            Principal principal,
            @RequestParam("kind") String kind,
            @RequestParam("file") MultipartFile file
    ) {
        return clips.storeClip(projectId, principal.getName(), AudioKind.from(kind), file);
    }

    @PutMapping("/audio-clips/{clipId}")
    public AudioClipResponse renameClip(
            @PathVariable UUID clipId, Principal principal, @Valid @RequestBody RenameAudioClipRequest request) {
        return clips.renameClip(clipId, principal.getName(), request);
    }

    @DeleteMapping("/audio-clips/{clipId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteClip(@PathVariable UUID clipId, Principal principal) {
        clips.deleteClip(clipId, principal.getName());
    }
}
