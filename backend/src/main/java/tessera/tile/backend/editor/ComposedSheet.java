package tessera.tile.backend.editor;

import java.awt.image.BufferedImage;
import java.util.Map;

/**
 * The image of a composed tileset and its tile map, which describes each used slot by its {@code "col,row"} key.
 *
 * @param width new tiles only use the columns within this width. An imported image can be wider.
 */
record ComposedSheet(BufferedImage image, Map<String, Object> tileMap, int width, int tileWidth, int tileHeight) {

    int columns() {
        return Math.max(1, width / tileWidth);
    }

    int height() {
        return image.getHeight();
    }

    int rows() {
        return Math.max(1, height() / tileHeight);
    }
}
