package tessera.tile.backend.editor;

import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Answers 409 when something cannot be removed, and names what still uses it. */
public final class UsageConflict {
    private static final int LISTED_NAMES = 5;

    private UsageConflict() {
    }

    /** The message is "problem: names. solution". */
    public static void requireNoUser(List<String> names, String problem, String solution) {
        if (names.isEmpty()) return;
        String listed = names.stream().sorted().limit(LISTED_NAMES).collect(Collectors.joining(", "));
        if (names.size() > LISTED_NAMES) listed += " and %d more".formatted(names.size() - LISTED_NAMES);
        throw new ResponseStatusException(HttpStatus.CONFLICT, "%s: %s. %s".formatted(problem, listed, solution));
    }
}
