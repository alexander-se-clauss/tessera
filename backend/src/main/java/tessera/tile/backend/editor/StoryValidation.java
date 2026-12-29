package tessera.tile.backend.editor;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import tessera.tile.backend.editor.model.StoryData;
import tessera.tile.backend.editor.model.StoryData.Phase;

/** The rules for the list of story phases. */
final class StoryValidation {
    /** The built-in first phase. */
    static final String STANDARD = "Standard";
    /** Refers to the built-in phase where a phase has to be chosen. All others have a UUID. */
    static final String STANDARD_ID = "standard";
    /** The property of an event or an answer with the phase from which it advances the story. */
    static final String SOURCE_PROPERTY = "fromPhase";
    static final int MAX_NAME_LENGTH = 60;
    static final int MAX_PHASES = 50;

    private StoryValidation() {
    }

    /** Returns the phases with trimmed names. */
    static List<Phase> normalize(List<Phase> phases) {
        if (phases == null) throw new IllegalArgumentException("Story phases are required.");
        if (phases.size() > MAX_PHASES) throw new IllegalArgumentException("A story has at most %d phases.".formatted(MAX_PHASES));
        Set<String> ids = new HashSet<>();
        Set<String> names = new HashSet<>();
        names.add(STANDARD.toLowerCase(Locale.ROOT));
        return phases.stream().map(phase -> {
            if (phase == null || !isUuid(phase.id()) || !ids.add(phase.id())) {
                throw new IllegalArgumentException("Every story phase needs its own ID.");
            }
            String name = phase.name() == null ? "" : phase.name().strip();
            if (name.isEmpty()) throw new IllegalArgumentException("Every story phase needs a name.");
            if (name.length() > MAX_NAME_LENGTH) {
                throw new IllegalArgumentException("The name of a story phase has at most %d characters.".formatted(MAX_NAME_LENGTH));
            }
            if (!names.add(name.toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException(name.equalsIgnoreCase(STANDARD)
                        ? "\"%s\" is the name of the built-in phase.".formatted(STANDARD)
                        : "There is more than one story phase \"%s\".".formatted(name));
            }
            return new Phase(phase.id(), name);
        }).toList();
    }

    /** Each phase builds on the one before. So the stored ones keep their order, and new ones come after them. */
    static void requireSameOrder(StoryData stored, List<Phase> phases) {
        Set<String> requested = ids(phases);
        List<String> kept = stored.phases().stream().map(Phase::id).filter(requested::contains).toList();
        if (!phases.stream().map(Phase::id).limit(kept.size()).toList().equals(kept)) {
            throw new IllegalArgumentException("Story phases cannot change their order. New ones come last.");
        }
    }

    /** The story can advance only from a phase that another one follows. */
    static void requireSource(StoryData story, String phaseId, String place) {
        List<Phase> phases = story.phases();
        boolean isLast = phases.isEmpty() ? STANDARD_ID.equals(phaseId) : phases.getLast().id().equals(phaseId);
        if (isLast) throw new IllegalArgumentException("%s: No phase follows the last one, so the story cannot advance from it.".formatted(place));
        if (!STANDARD_ID.equals(phaseId) && !ids(phases).contains(phaseId)) {
            throw new IllegalArgumentException("%s: Choose a phase of the project from which the story advances.".formatted(place));
        }
    }

    static Set<String> ids(List<Phase> phases) {
        return phases.stream().map(Phase::id).collect(Collectors.toSet());
    }

    /** Only the usual spelling, because IDs are compared as text. */
    private static boolean isUuid(String id) {
        try {
            return id != null && UUID.fromString(id).toString().equals(id);
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }
}
