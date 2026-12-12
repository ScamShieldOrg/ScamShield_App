package com.be.scamshield.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.supabase.storage")
@Getter
@Setter
public class SupabaseStorageProperties {
    private String region = "ap-south-1";
    private String accessKeyId = "";
    private String secretAccessKey = "";
    private String bucketName = "evidences";
    private String endpointOverride = "";
    private String audioFolderPrefix = "audio-recordings";
    private long audioPlaybackUrlExpirationSeconds = 900L;
}
