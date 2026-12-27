package tessera.tile.backend.editor;

public final class EditorValidation {

    private EditorValidation() {
    }

    public static String normalizeName(String value) {
        String normalized = value == null ? "" : value.trim();
        if (normalized.isBlank()) throw new IllegalArgumentException("Name is required.");
        return normalized;
    }

    static void validateCoordinates(int x, int y, int width, int height, String label) {
        if (x < 0 || x >= width || y < 0 || y >= height) {
            throw new IllegalArgumentException(label + " coordinates are outside the map bounds.");
        }
    }
}
