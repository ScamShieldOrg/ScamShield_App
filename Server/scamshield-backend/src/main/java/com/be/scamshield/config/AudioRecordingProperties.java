package com.be.scamshield.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConfigurationProperties(prefix = "app.audio")
@Getter
@Setter
public class AudioRecordingProperties {
    /** Exact contract size limit: 100 MB = 100,000,000 bytes. */
    private long maxFileBytes = 100_000_000L;

    /** Exact contract duration limit: 60 minutes = 3,600 seconds. */
    private int maxDurationSeconds = 3_600;

    /** Maximum transcript text length in characters. */
    private int maxTranscriptChars = 250_000;

    /** Max raw audio bytes sent inline to Gemini STT REST API (~18.7 MB after base64, under Gemini's 20 MB request cap). */
    private long maxSttInlineBytes = 14_000_000L;

    /** Media inspection (ffprobe) command and timeout. */
    private String ffprobeExecutable = "ffprobe";
    private int ffprobeTimeoutSeconds = 15;

    /** Private S3 storage configuration for call recordings. */
    private Storage storage = new Storage();

    /** Gemini multimodal STT configuration migrated from proto_voice. */
    private Stt stt = new Stt();

    /** Reconciliation configuration for stale uploads and orphaned S3 objects. */
    private Reconciliation reconciliation = new Reconciliation();

    @Getter
    @Setter
    public static class Storage {
        private String region = "ap-south-1";
        private String accessKeyId = "";
        private String secretAccessKey = "";
        private String endpointOverride = "";
        private String bucketName = "evidences";
        /** Dedicated folder prefix inside the shared Supabase Storage bucket. */
        private String folderPrefix = "audio-recordings";
        private long playbackUrlExpirationSeconds = 900L;
        private boolean localFallbackEnabled = false;
        private String localFallbackDir = "";
    }

    @Getter
    @Setter
    public static class Stt {
        private String geminiApiKey = "";
        private String geminiBaseUrl = "https://generativelanguage.googleapis.com";
        private List<String> geminiModels = List.of(
                "gemini-3-flash-preview",
                "gemini-3.1-flash-lite",
                "gemini-flash-latest"
        );
        private int timeoutSeconds = 45;
    }

    @Getter
    @Setter
    public static class Reconciliation {
        private boolean enabled = true;
        private long gracePeriodMinutes = 15L;
    }
}
