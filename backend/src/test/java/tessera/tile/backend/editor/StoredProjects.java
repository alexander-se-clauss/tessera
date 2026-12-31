package tessera.tile.backend.editor;

import tessera.tile.backend.editor.EditorDtos.ProjectResponse;

/** Reads one project like the editor, which only loads the list. */
public final class StoredProjects {
    private StoredProjects() {
    }

    public static ProjectResponse find(ProjectService projects, long id, String username) {
        return projects.listProjects(username).stream().filter(project -> project.id() == id).findFirst().orElseThrow();
    }
}
