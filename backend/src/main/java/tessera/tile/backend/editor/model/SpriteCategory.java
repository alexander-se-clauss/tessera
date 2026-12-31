package tessera.tile.backend.editor.model;

import java.util.Map;

/** What a sprite is made for. Stored as {@code category} in its metadata. Sprites from before there were categories have none. */
public enum SpriteCategory {
    /** For the player, enemies and NPCs. */
    CHARACTER("character"),
    /** For visual effects, such as the destruction of an object. */
    EFFECT("effect");

    private final String value;

    SpriteCategory(String value) {
        this.value = value;
    }

    public static SpriteCategory of(TilesetEntity sprite) {
        return fromMetadata(sprite.getMetadata());
    }

    public static SpriteCategory fromMetadata(Map<String, Object> metadata) {
        Object stored = metadata == null ? null : metadata.get("category");
        if (stored == null) return CHARACTER;
        for (SpriteCategory category : values()) {
            if (category.value.equals(stored)) return category;
        }
        throw new IllegalArgumentException("Unknown sprite category: " + stored);
    }
}
