package tessera.tile.backend.editor.model;

/** An area on the image of a sprite, as the sprite dialog stores it. */
public record SpriteFrameData(
        int col,
        int row,
        int spanX,
        int spanY,
        int offsetX,
        int offsetY,
        Integer pixelX,
        Integer pixelY,
        Integer pixelW,
        Integer pixelH,
        int duration
) {
}
