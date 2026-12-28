package tessera.tile.backend.editor.audio;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.model.AudioFormat;

class AudioFormatDetectorTest {

    @Test
    void recognizesSupportedFiles() {
        assertThat(AudioFormatDetector.detect(AudioFiles.wav())).contains(AudioFormat.WAV);
        assertThat(AudioFormatDetector.detect(AudioFiles.wav(3, 2, 10))).contains(AudioFormat.WAV);
        assertThat(AudioFormatDetector.detect(AudioFiles.mp3(0, 3))).contains(AudioFormat.MP3);
        assertThat(AudioFormatDetector.detect(AudioFiles.mp3(300, 3))).contains(AudioFormat.MP3);
        assertThat(AudioFormatDetector.detect(AudioFiles.ogg("\u0001vorbis"))).contains(AudioFormat.OGG);
        assertThat(AudioFormatDetector.detect(AudioFiles.ogg("OpusHead"))).contains(AudioFormat.OGG);
    }

    @Test
    void rejectsOtherAndDamagedFiles() {
        assertThat(AudioFormatDetector.detect(new byte[0])).isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.text("just some text"))).isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.wav(2, 1, 100))).as("compressed WAV").isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.wav(1, 6, 100))).as("surround").isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.wav(1, 1, 0))).as("no samples").isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.mp3(300, 0))).as("only a tag").isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.mp3(0, 1))).as("a single frame").isEmpty();
        assertThat(AudioFormatDetector.detect(AudioFiles.ogg("\u0080theora"))).as("video").isEmpty();
    }

    @Test
    void neverReadsBeyondATruncatedFile() {
        for (byte[] file : new byte[][] {
                AudioFiles.wav(), AudioFiles.mp3(300, 3), AudioFiles.ogg("OpusHead")}) {
            for (int length = 0; length < file.length; length++) {
                assertThat(AudioFormatDetector.detect(Arrays.copyOf(file, length))).isNotNull();
            }
        }
    }
}
