package tessera.tile.backend.editor;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Checks the sounds in settings: "off", "bundled:<id>" of a clip of the frontend, or "custom:<id>" of an uploaded one. */
@Component
public class SoundReferences {

    /** Silence, or for the music of a fight: what plays goes on. */
    public static final String OFF = "off";

    private static final String CUSTOM = "custom:";
    private static final Pattern CHOICE = Pattern.compile(
            "off|bundled:[a-z0-9-]{1,60}|custom:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private static final Pattern CUE = Pattern.compile("[a-z][A-Za-z]{0,39}");
    private static final int MAX_CUES = 100;

    private final AudioClipRepository clips;

    SoundReferences(AudioClipRepository clips) {
        this.clips = clips;
    }

    /** The sounds of one place by cue. Null is none. The names of the cues are only known to the frontend. */
    public void requireValidCues(Long projectId, Map<String, String> sounds, Collection<String> storedChoices) {
        if (sounds == null) return;
        if (sounds.size() > MAX_CUES || !sounds.keySet().stream().allMatch(cue -> CUE.matcher(cue).matches())) {
            throw new IllegalArgumentException("The names of the cues are not valid.");
        }
        requireValid(projectId, sounds.values(), storedChoices);
    }

    /** Null is no choice. */
    public void requireValid(Long projectId, String choice, String storedChoice) {
        if (choice != null) requireValid(projectId, List.of(choice), storedChoice == null ? List.of() : List.of(storedChoice));
    }

    /**
     * A stored reference is always accepted, also if its clip is gone. Otherwise, it would block every other change.
     * Whether a bundled clip exists is only known to the frontend.
     */
    public void requireValid(Long projectId, Collection<String> choices, Collection<String> storedChoices) {
        for (String choice : choices) {
            if (choice == null || !CHOICE.matcher(choice).matches()) {
                throw new IllegalArgumentException("A sound must be off, an uploaded clip or an included one.");
            }
            if (!choice.startsWith(CUSTOM) || storedChoices.contains(choice)) continue;
            UUID clipId = UUID.fromString(choice.substring(CUSTOM.length()));
            clips.findById(clipId)
                    .filter(clip -> clip.getProject().getId().equals(projectId))
                    .orElseThrow(() -> new IllegalArgumentException("A chosen sound does not belong to this project."));
        }
    }
}
