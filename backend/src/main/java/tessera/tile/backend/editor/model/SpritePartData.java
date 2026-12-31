package tessera.tile.backend.editor.model;

/** Without a sprite ID, the frame is on the image of the sprite that owns the part. */
public record SpritePartData(Long spriteId, SpriteFrameData frame, int offsetX, int offsetY, String order, boolean flip, boolean flipY) {
}
