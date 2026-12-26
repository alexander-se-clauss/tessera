package tessera.tile.backend.editor.model;

import java.util.Objects;
import java.util.stream.Stream;
import tessera.tile.backend.editor.model.EquipmentData.Icon;

/** How a project changes the HUD. A missing value means the built-in behavior, which only the frontend knows. */
public record HudSettingsData(
        Icons icons,
        Boolean showHealth,
        Boolean showRupees,
        Boolean showKeys,
        Boolean alwaysShowSmallKeys,
        Boolean padCounters
) {

    /** Single frames of sprites that replace the drawn icons. */
    public record Icons(Icon fullHeart, Icon halfHeart, Icon emptyHeart, Icon rupee, Icon smallKey, Icon bossKey) {

        public Stream<Icon> all() {
            return Stream.of(fullHeart, halfHeart, emptyHeart, rupee, smallKey, bossKey).filter(Objects::nonNull);
        }
    }

    public Stream<Icon> allIcons() {
        return icons == null ? Stream.empty() : icons.all();
    }
}
