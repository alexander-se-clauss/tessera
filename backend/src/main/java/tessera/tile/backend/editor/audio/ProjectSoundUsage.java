package tessera.tile.backend.editor.audio;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;
import tessera.tile.backend.editor.ProjectRepository;

/** The clips that the cues of a project use. */
@Component
class ProjectSoundUsage implements AudioClipReferences {

    private final ProjectRepository projects;

    ProjectSoundUsage(ProjectRepository projects) {
        this.projects = projects;
    }

    @Override
    public List<String> usersOf(Long projectId, String reference) {
        return projects.findById(projectId).stream()
                .flatMap(project -> project.getSounds().entrySet().stream())
                .filter(cue -> reference.equals(cue.getValue()))
                .map(Map.Entry::getKey)
                .map(cue -> "Project sound \"%s\"".formatted(readable(cue)))
                .toList();
    }

    /** "enemyHurt" is "enemy hurt". */
    private static String readable(String cue) {
        return cue.replaceAll("([A-Z])", " $1").toLowerCase(Locale.ROOT);
    }
}
