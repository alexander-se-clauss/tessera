package tessera.tile.backend.editor.audio;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/** Small valid files for tests. */
public final class AudioFiles {
    private AudioFiles() {
    }

    static byte[] wav(int encoding, int channels, int samples) {
        int size = samples * channels * 2;
        ByteBuffer file = ByteBuffer.allocate(44 + size).order(ByteOrder.LITTLE_ENDIAN);
        file.put(text("RIFF")).putInt(36 + size).put(text("WAVEfmt ")).putInt(16);
        file.putShort((short) encoding).putShort((short) channels).putInt(22_050).putInt(22_050 * channels * 2);
        file.putShort((short) (channels * 2)).putShort((short) 16).put(text("data")).putInt(size);
        return file.array();
    }

    public static byte[] wav() {
        return wav(1, 1, 100);
    }

    /** MPEG 1 Layer III frames with 128 kbit/s and 44.1 kHz, which are 417 bytes long. */
    static byte[] mp3(int tagSize, int frames) {
        ByteBuffer file = ByteBuffer.allocate((tagSize > 0 ? 10 + tagSize : 0) + frames * 417);
        if (tagSize > 0) {
            file.put(text("ID3")).put(new byte[] {4, 0, 0, 0, 0, (byte) (tagSize >> 7), (byte) (tagSize & 0x7F)});
            file.position(10 + tagSize);
        }
        for (int frame = 0; frame < frames; frame++) {
            file.putInt(file.position(), 0xFFFB9000).position(file.position() + 417);
        }
        return file.array();
    }

    static byte[] ogg(String codec) {
        ByteBuffer file = ByteBuffer.allocate(80);
        file.put(text("OggS")).put(26, (byte) 1).position(28);
        return file.put(text(codec)).array();
    }

    static byte[] text(String value) {
        return value.getBytes(StandardCharsets.ISO_8859_1);
    }
}
