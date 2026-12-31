package tessera.tile.backend.editor;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Decides who may load a stored image. Images are private to the owner of their project. */
@Service
public class AssetAccessService {

    /** One or more path segments, but not {@code .} or {@code ..}. */
    private static final String FILE = "(?:/(?!\\.{1,2}(?:/|$))[^/\\\\]+)+";
    private static final Pattern PROJECT_FILE = Pattern.compile("/assets/projects/(\\d{1,18})" + FILE);

    private final ProjectRepository projectRepository;

    public AssetAccessService(ProjectRepository projectRepository) {
        this.projectRepository = projectRepository;
    }

    /** {@code path} is a decoded path that starts with {@code /assets/}. Unknown locations are not readable. */
    @Transactional(readOnly = true)
    public boolean canRead(String path, String username) {
        Matcher projectFile = PROJECT_FILE.matcher(path);
        return projectFile.matches()
                && projectRepository.existsByIdAndOwnerUsername(Long.valueOf(projectFile.group(1)), username);
    }
}
