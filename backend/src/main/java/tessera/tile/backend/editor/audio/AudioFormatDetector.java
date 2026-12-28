package tessera.tile.backend.editor.audio;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import tessera.tile.backend.editor.model.AudioFormat;

/** Recognizes the supported files by their content, not by their name or MIME type. It does not decode the sound. */
final class AudioFormatDetector {

    /** Some files have padding or a damaged frame between the tag and the first sound. */
    private static final int MAX_MP3_PADDING = 8192;
    private static final int[] MPEG1_BITRATES = {0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320};
    private static final int[] MPEG2_BITRATES = {0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160};
    private static final int[] MPEG1_SAMPLE_RATES = {44_100, 48_000, 32_000};

    private AudioFormatDetector() {
    }

    static Optional<AudioFormat> detect(byte[] bytes) {
        if (isWav(bytes)) return Optional.of(AudioFormat.WAV);
        if (isOgg(bytes)) return Optional.of(AudioFormat.OGG);
        if (isMp3(bytes)) return Optional.of(AudioFormat.MP3);
        return Optional.empty();
    }

    /** Uncompressed sound with one or two channels. */
    private static boolean isWav(byte[] bytes) {
        if (!hasText(bytes, 0, "RIFF") || !hasText(bytes, 8, "WAVE")) return false;
        ByteBuffer data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        boolean hasFormat = false;
        long position = 12;
        while (position + 8 <= bytes.length) {
            int chunk = (int) position;
            long size = Integer.toUnsignedLong(data.getInt(chunk + 4));
            if (hasText(bytes, chunk, "fmt ")) {
                if (size < 16 || chunk + 24 > bytes.length) return false;
                int encoding = Short.toUnsignedInt(data.getShort(chunk + 8));
                int channels = Short.toUnsignedInt(data.getShort(chunk + 10));
                // PCM, float, and the extended header that some programs write for both.
                hasFormat = (encoding == 1 || encoding == 3 || encoding == 0xFFFE) && (channels == 1 || channels == 2);
            } else if (hasText(bytes, chunk, "data")) {
                return hasFormat && size > 0 && chunk + 8 < bytes.length;
            }
            // Chunks start at even positions.
            position += 8 + size + (size & 1);
        }
        return false;
    }

    /** The first packet names the codec. Ogg files can also contain video or other codecs. */
    private static boolean isOgg(byte[] bytes) {
        if (!hasText(bytes, 0, "OggS") || bytes.length < 28) return false;
        int packet = 27 + Byte.toUnsignedInt(bytes[26]);
        return hasText(bytes, packet, "\u0001vorbis") || hasText(bytes, packet, "OpusHead");
    }

    /** Two frames in a row, because the start of a single one also occurs in other files. */
    private static boolean isMp3(byte[] bytes) {
        long start = 0;
        if (hasText(bytes, 0, "ID3") && bytes.length >= 10) {
            int size = (bytes[6] & 0x7F) << 21 | (bytes[7] & 0x7F) << 14 | (bytes[8] & 0x7F) << 7 | bytes[9] & 0x7F;
            boolean hasFooter = (bytes[5] & 0x10) != 0;
            start = 10L + size + (hasFooter ? 10 : 0);
        }
        for (long position = start; position <= start + MAX_MP3_PADDING && position + 4 <= bytes.length; position++) {
            int length = mp3FrameLength(bytes, (int) position);
            if (length > 0 && mp3FrameLength(bytes, (int) position + length) > 0) return true;
        }
        return false;
    }

    /** Returns 0 if no Layer III frame starts here. */
    private static int mp3FrameLength(byte[] bytes, int position) {
        if (position + 4 > bytes.length) return 0;
        int header = ByteBuffer.wrap(bytes, position, 4).getInt();
        int version = header >>> 19 & 3;
        int layer = header >>> 17 & 3;
        int bitrateIndex = header >>> 12 & 15;
        int sampleRateIndex = header >>> 10 & 3;
        boolean isFrame = header >>> 21 == 0x7FF && version != 1 && layer == 1
                && bitrateIndex != 0 && bitrateIndex != 15 && sampleRateIndex != 3;
        if (!isFrame) return 0;
        boolean isMpeg1 = version == 3;
        int bitrate = (isMpeg1 ? MPEG1_BITRATES : MPEG2_BITRATES)[bitrateIndex] * 1000;
        int sampleRate = MPEG1_SAMPLE_RATES[sampleRateIndex] / (isMpeg1 ? 1 : version == 2 ? 2 : 4);
        int padding = header >>> 9 & 1;
        return (isMpeg1 ? 144 : 72) * bitrate / sampleRate + padding;
    }

    private static boolean hasText(byte[] bytes, int position, String text) {
        byte[] expected = text.getBytes(StandardCharsets.ISO_8859_1);
        if (position < 0 || position + expected.length > bytes.length) return false;
        for (int index = 0; index < expected.length; index++) {
            if (bytes[position + index] != expected[index]) return false;
        }
        return true;
    }
}
