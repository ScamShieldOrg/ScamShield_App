package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.exception.AudioPayloadTooLargeException;
import com.be.scamshield.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AudioMediaInspectorTest {

    private final AudioRecordingProperties properties = new AudioRecordingProperties();
    private final AudioMediaInspector inspector = new AudioMediaInspector(properties, new ObjectMapper());

    @Test
    void acceptsM4aMp3WavAtExactSizeAndDurationLimits() {
        String m4aProbe = """
                {"streams":[{"codec_type":"audio","codec_name":"aac","duration":"3600.0"}],"format":{"format_name":"mov,mp4,m4a,3gp,3g2,mj2","duration":"3600.0"}}
                """;
        var m4a = inspector.parseAndValidateProbeJson(m4aProbe, 100_000_000L, 100_000_000L, 3_600);
        assertThat(m4a.canonicalExtension()).isEqualTo("m4a");
        assertThat(m4a.canonicalMimeType()).isEqualTo("audio/mp4");
        assertThat(m4a.durationSeconds()).isEqualTo(3_600);

        String mp3Probe = """
                {"streams":[{"codec_type":"audio","codec_name":"mp3"}],"format":{"format_name":"mp3","duration":"300.0"}}
                """;
        var mp3 = inspector.parseAndValidateProbeJson(mp3Probe, 5_000_000L, 100_000_000L, 3_600);
        assertThat(mp3.canonicalExtension()).isEqualTo("mp3");
        assertThat(mp3.canonicalMimeType()).isEqualTo("audio/mpeg");
        assertThat(mp3.durationSeconds()).isEqualTo(300);

        String wavProbe = """
                {"streams":[{"codec_type":"audio","codec_name":"pcm_s16le"}],"format":{"format_name":"wav","duration":"420.0"}}
                """;
        var wav = inspector.parseAndValidateProbeJson(wavProbe, 12_000_000L, 100_000_000L, 3_600);
        assertThat(wav.canonicalExtension()).isEqualTo("wav");
        assertThat(wav.canonicalMimeType()).isEqualTo("audio/wav");
        assertThat(wav.durationSeconds()).isEqualTo(420);
    }

    @Test
    void rejectsOver100MbOver60MinNoAudioTrackAndUnsupportedFormat() {
        String validM4a = """
                {"streams":[{"codec_type":"audio","codec_name":"aac"}],"format":{"format_name":"mov,mp4,m4a","duration":"60.0"}}
                """;
        assertThatThrownBy(() -> inspector.parseAndValidateProbeJson(validM4a, 100_000_001L, 100_000_000L, 3_600))
                .isInstanceOf(AudioPayloadTooLargeException.class);

        String overHour = """
                {"streams":[{"codec_type":"audio","codec_name":"aac"}],"format":{"format_name":"mov,mp4,m4a","duration":"3600.5"}}
                """;
        assertThatThrownBy(() -> inspector.parseAndValidateProbeJson(overHour, 1_000_000L, 100_000_000L, 3_600))
                .isInstanceOf(BadRequestException.class);

        String videoOnly = """
                {"streams":[{"codec_type":"video","codec_name":"h264"}],"format":{"format_name":"mp4","duration":"15.0"}}
                """;
        assertThatThrownBy(() -> inspector.parseAndValidateProbeJson(videoOnly, 1_000_000L, 100_000_000L, 3_600))
                .isInstanceOf(BadRequestException.class);

        String unsupportedOgg = """
                {"streams":[{"codec_type":"audio","codec_name":"opus"}],"format":{"format_name":"ogg","duration":"15.0"}}
                """;
        assertThatThrownBy(() -> inspector.parseAndValidateProbeJson(unsupportedOgg, 1_000_000L, 100_000_000L, 3_600))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void stagesRealWavWithFfprobeAndCleansUpTempFilesOnBothSuccessAndFailure() throws Exception {
        byte[] wavBytes = buildValidPcmWavBytes(16000, 1);
        MockMultipartFile validFile = new MockMultipartFile("audio", "call.wav", "audio/wav", wavBytes);

        Path tempPath;
        try (var inspected = inspector.stageAndInspect(validFile)) {
            tempPath = inspected.tempFile();
            assertThat(Files.exists(tempPath)).isTrue();
            assertThat(inspected.canonicalExtension()).isEqualTo("wav");
            assertThat(inspected.durationSeconds()).isEqualTo(1);
            assertThat(inspected.sha256Checksum()).hasSize(64);
        }
        assertThat(Files.exists(tempPath)).isFalse();

        MockMultipartFile corrupt = new MockMultipartFile(
                "audio", "fake.m4a", "audio/mp4", "not-real-audio-data".getBytes());
        assertThatThrownBy(() -> inspector.stageAndInspect(corrupt))
                .isInstanceOf(BadRequestException.class);
    }

    private static byte[] buildValidPcmWavBytes(int sampleRate, int seconds) {
        int numSamples = sampleRate * seconds;
        int dataSize = numSamples * 2;
        ByteBuffer header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        header.put("RIFF".getBytes());
        header.putInt(36 + dataSize);
        header.put("WAVE".getBytes());
        header.put("fmt ".getBytes());
        header.putInt(16);
        header.putShort((short) 1);
        header.putShort((short) 1);
        header.putInt(sampleRate);
        header.putInt(sampleRate * 2);
        header.putShort((short) 2);
        header.putShort((short) 16);
        header.put("data".getBytes());
        header.putInt(dataSize);

        ByteArrayOutputStream out = new ByteArrayOutputStream(44 + dataSize);
        out.writeBytes(header.array());
        out.writeBytes(new byte[dataSize]);
        return out.toByteArray();
    }
}
