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
    private static final Pattern IMPORT_FILE = Pattern.compile("(/assets/imports/[0-9a-f-]{36})" + FILE);

    private final ProjectRepository projectRepository;
    private final AssetImportRepository assetImportRepository;

    public AssetAccessService(ProjectRepository projectRepository, AssetImportRepository assetImportRepository) {
        this.projectRepository = projectRepository;
        this.assetImportRepository = assetImportRepository;
    }

    /** {@code path} is a decoded path that starts with {@code /assets/}. Unknown locations are not readable. */
    @Transactional(readOnly = true)
    public boolean canRead(String path, String username) {
        Matcher projectFile = PROJECT_FILE.matcher(path);
        if (projectFile.matches()) {
            return projectRepository.existsByIdAndOwnerUsername(Long.valueOf(projectFile.group(1)), username);
        }
        Matcher importFile = IMPORT_FILE.matcher(path);
        return importFile.matches() && assetImportRepository.existsBySourceImagePathAndProjectOwnerUsername(
                importFile.group(1) + "/source.png", username);
    }
}
