package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.config.SupabaseStorageProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.repository.AudioRecordingRepository;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Object;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AudioRecordingStorageServiceTest {

    @Test
    void uploadsFromFileGeneratesSystemKeysAndExpiringHttpsPlaybackUrl() throws Exception {
        var storageProps = configuredStorageProps();
        var props = new AudioRecordingProperties();
        var factory = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var presigner = mock(S3Presigner.class);
        var presigned = mock(PresignedGetObjectRequest.class);
        var repo = mock(AudioRecordingRepository.class);

        when(factory.createClient("ap-south-1", "ak", "sk", "https://s3.example")).thenReturn(s3);
        when(factory.createPresigner("ap-south-1", "ak", "sk", "https://s3.example", true)).thenReturn(presigner);
        when(presigned.url()).thenReturn(URI.create("http://s3.example/evidences/audio-recordings/7/id.m4a?sig=1").toURL());
        when(presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presigned);

        var service = new AudioRecordingStorageService(factory, storageProps, props, repo, noOpTxManager());
        UUID id = UUID.randomUUID();
        String key = service.buildSystemStorageKey(7L, id, "m4a");
        assertThat(key).isEqualTo("audio-recordings/7/" + id + ".m4a");

        String retryKey = service.buildRetryStorageKey(7L, id, "m4a");
        assertThat(retryKey).startsWith("audio-recordings/7/" + id + "-").endsWith(".m4a");
        assertThat(retryKey).isNotEqualTo(key);

        Path tmp = Files.createTempFile("test-audio-", ".m4a");
        try {
            Files.write(tmp, new byte[]{1, 2, 3});
            service.uploadFile(key, tmp, "audio/mp4", "abc123");
            verify(s3).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        } finally {
            Files.deleteIfExists(tmp);
        }

        var playback = service.createPlaybackUrl(key, "user-name.m4a");
        assertThat(playback.url()).startsWith("https://");
        assertThat(playback.expiresInSeconds()).isEqualTo(900L);
    }

    @Test
    @SuppressWarnings("unchecked")
    void reconcilesStaleUploadsAndRemovesOrphanedObjectsWithoutTouchingReadyRecords() {
        var storageProps = configuredStorageProps();
        var props = new AudioRecordingProperties();
        var factory = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var repo = mock(AudioRecordingRepository.class);
        when(factory.createClient("ap-south-1", "ak", "sk", "https://s3.example")).thenReturn(s3);

        UUID recoverableId = UUID.randomUUID();
        UUID missingObjectId = UUID.randomUUID();
        AudioRecording recoverable = AudioRecording.builder()
                .id(recoverableId).userId(1L).clientRecordingId("c1")
                .storageKey("audio-recordings/1/" + recoverableId + ".m4a")
                .transcript("A: Xin chào").status(AudioRecordingStatus.UPLOADING)
                .updatedAt(Instant.now().minus(30, ChronoUnit.MINUTES))
                .version(1L)
                .build();
        AudioRecording missingObj = AudioRecording.builder()
                .id(missingObjectId).userId(1L).clientRecordingId("c2")
                .storageKey("audio-recordings/1/" + missingObjectId + ".m4a")
                .transcript("A: Alo").status(AudioRecordingStatus.UPLOADING)
                .updatedAt(Instant.now().minus(30, ChronoUnit.MINUTES))
                .version(1L)
                .build();

        when(repo.findByStatusAndUpdatedAtBefore(eq(AudioRecordingStatus.UPLOADING), any(Instant.class)))
                .thenReturn(List.of(recoverable, missingObj));
        when(repo.claimStaleWithTranscript(eq(recoverableId), eq(1L), any(Instant.class), eq(AudioRecordingStatus.READY), any(Instant.class)))
                .thenReturn(1);
        when(repo.claimStaleWithTranscript(eq(missingObjectId), eq(1L), any(Instant.class), eq(AudioRecordingStatus.FAILED), any(Instant.class)))
                .thenReturn(1);
        when(s3.headObject(HeadObjectRequest.builder().bucket("evidences").key(recoverable.getStorageKey()).build()))
                .thenReturn(HeadObjectResponse.builder().build());
        when(s3.headObject(HeadObjectRequest.builder().bucket("evidences").key(missingObj.getStorageKey()).build()))
                .thenThrow(NoSuchKeyException.builder().message("missing").build());

        String orphanKey = "audio-recordings/99/orphan.m4a";
        String trackedKey = recoverable.getStorageKey();
        String nonAudioSharedBucketKey = "evidences/users/1/evidence.png";
        when(s3.listObjectsV2(any(ListObjectsV2Request.class))).thenReturn(
                ListObjectsV2Response.builder()
                        .contents(List.of(
                                S3Object.builder().key(orphanKey).lastModified(Instant.now().minus(1, ChronoUnit.HOURS)).build(),
                                S3Object.builder().key(trackedKey).lastModified(Instant.now().minus(1, ChronoUnit.HOURS)).build(),
                                S3Object.builder().key(nonAudioSharedBucketKey).lastModified(Instant.now().minus(2, ChronoUnit.HOURS)).build()
                        ))
                        .isTruncated(false)
                        .build()
        );
        when(repo.existsByStorageKey(orphanKey)).thenReturn(false);
        when(repo.existsByStorageKey(trackedKey)).thenReturn(true);

        var service = new AudioRecordingStorageService(factory, storageProps, props, repo, noOpTxManager());
        service.reconcileStaleUploads();

        verify(repo).claimStaleWithTranscript(eq(recoverableId), eq(1L), any(Instant.class), eq(AudioRecordingStatus.READY), any(Instant.class));
        verify(repo).claimStaleWithTranscript(eq(missingObjectId), eq(1L), any(Instant.class), eq(AudioRecordingStatus.FAILED), any(Instant.class));
        verify(repo, never()).delete(any(AudioRecording.class));
        verify(s3, times(1)).deleteObject(any(Consumer.class));
        verify(repo, never()).existsByStorageKey(nonAudioSharedBucketKey);
    }

    @Test
    @SuppressWarnings("unchecked")
    void reconciliationDoesNotDeleteObjectWhenFinalizationAlreadyCommittedReady() {
        var storageProps = configuredStorageProps();
        var props = new AudioRecordingProperties();
        var factory = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var repo = mock(AudioRecordingRepository.class);
        when(factory.createClient("ap-south-1", "ak", "sk", "https://s3.example")).thenReturn(s3);

        UUID id = UUID.randomUUID();
        String key = "audio-recordings/1/" + id + ".m4a";
        AudioRecording staleSnapshot = AudioRecording.builder()
                .id(id).userId(1L).clientRecordingId("slow-stt")
                .storageKey(key).transcript(null)
                .status(AudioRecordingStatus.UPLOADING)
                .updatedAt(Instant.now().minus(5, ChronoUnit.MINUTES))
                .version(0L)
                .build();

        when(repo.findByStatusAndUpdatedAtBefore(eq(AudioRecordingStatus.UPLOADING), any(Instant.class)))
                .thenReturn(List.of(staleSnapshot));
        // Finalization already committed READY (version bumped to 1), so conditional claim returns 0
        when(repo.claimStaleIncompleteForCleanup(eq(id), eq(0L), any(Instant.class), any(Instant.class)))
                .thenReturn(0);
        when(s3.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenReturn(ListObjectsV2Response.builder().contents(List.of()).isTruncated(false).build());

        var service = new AudioRecordingStorageService(factory, storageProps, props, repo, noOpTxManager());
        service.reconcileStaleUploads();

        verify(repo).claimStaleIncompleteForCleanup(eq(id), eq(0L), any(Instant.class), any(Instant.class));
        verify(s3, never()).deleteObject(any(Consumer.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void reconciliationClaimsFailedInDbBeforeDeletingS3ObjectForIncompleteUpload() {
        var storageProps = configuredStorageProps();
        var props = new AudioRecordingProperties();
        var factory = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var repo = mock(AudioRecordingRepository.class);
        when(factory.createClient("ap-south-1", "ak", "sk", "https://s3.example")).thenReturn(s3);

        UUID id = UUID.randomUUID();
        String key = "audio-recordings/1/" + id + ".m4a";
        AudioRecording stale = AudioRecording.builder()
                .id(id).userId(1L).clientRecordingId("abandoned")
                .storageKey(key).transcript(null)
                .status(AudioRecordingStatus.UPLOADING)
                .updatedAt(Instant.now().minus(30, ChronoUnit.MINUTES))
                .version(0L)
                .build();

        when(repo.findByStatusAndUpdatedAtBefore(eq(AudioRecordingStatus.UPLOADING), any(Instant.class)))
                .thenReturn(List.of(stale));
        when(repo.claimStaleIncompleteForCleanup(eq(id), eq(0L), any(Instant.class), any(Instant.class)))
                .thenReturn(1);
        when(s3.headObject(HeadObjectRequest.builder().bucket("evidences").key(key).build()))
                .thenReturn(HeadObjectResponse.builder().build());
        when(s3.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenReturn(ListObjectsV2Response.builder().contents(List.of()).isTruncated(false).build());

        var service = new AudioRecordingStorageService(factory, storageProps, props, repo, noOpTxManager());
        service.reconcileStaleUploads();

        InOrder order = inOrder(repo, s3);
        order.verify(repo).claimStaleIncompleteForCleanup(eq(id), eq(0L), any(Instant.class), any(Instant.class));
        order.verify(s3).deleteObject(any(Consumer.class));
    }

    private PlatformTransactionManager noOpTxManager() {
        return new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) { }

            @Override
            public void rollback(TransactionStatus status) { }
        };
    }

    private SupabaseStorageProperties configuredStorageProps() {
        var props = new SupabaseStorageProperties();
        props.setRegion("ap-south-1");
        props.setAccessKeyId("ak");
        props.setSecretAccessKey("sk");
        props.setEndpointOverride("https://s3.example");
        props.setBucketName("evidences");
        props.setAudioFolderPrefix("audio-recordings");
        return props;
    }
}
