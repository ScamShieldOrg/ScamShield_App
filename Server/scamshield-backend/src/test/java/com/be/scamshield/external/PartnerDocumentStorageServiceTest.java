package com.be.scamshield.external;

import com.be.scamshield.repository.PartnerDocumentRepository;
import com.be.scamshield.serviceImpl.PartnerRegistrationDraftStore;
import java.util.List;
import java.util.ArrayList;
import java.util.Optional;
import java.util.function.Consumer;
import java.time.Instant;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Object;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.util.ReflectionTestUtils;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(OutputCaptureExtension.class)
class PartnerDocumentStorageServiceTest {
    @Test
    void blankEndpointUsesTheSharedFactoryForUploadAndCleanup() {
        var clients = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        when(clients.createClient("ap-south-1", "access", "secret", "")).thenReturn(s3);
        when(s3.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenReturn(ListObjectsV2Response.builder().contents(List.of()).isTruncated(false).build());
        var service = new PartnerDocumentStorageService(clients,
                mock(PartnerDocumentRepository.class), mock(PartnerRegistrationDraftStore.class));
        ReflectionTestUtils.setField(service, "region", "ap-south-1");
        ReflectionTestUtils.setField(service, "accessKeyId", "access");
        ReflectionTestUtils.setField(service, "secretAccessKey", "secret");
        ReflectionTestUtils.setField(service, "endpoint", "");
        ReflectionTestUtils.setField(service, "bucket", "partner-documents");

        assertThat(service.uploadPendingBytes("draft", "license.pdf", "application/pdf", new byte[]{1}))
                .startsWith("pending/draft/");
        service.cleanupExpiredPendingObjects();

        verify(s3).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(s3).listObjectsV2(any(ListObjectsV2Request.class));
    }

    @Test
    void sweepsAbandonedSourceAndLateCopyButProtectsLiveDocumentsAndDraftsAcrossPages(CapturedOutput output) {
        var clients = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var documents = mock(PartnerDocumentRepository.class);
        var drafts = mock(PartnerRegistrationDraftStore.class);
        var service = configured(clients, s3, documents, drafts);
        var old = Instant.now().minusSeconds(7200);
        var recent = Instant.now().minusSeconds(30);
        when(drafts.find("active")).thenReturn(Optional.of(mock(PartnerRegistrationDraftStore.Draft.class)));
        when(documents.existsByStorageObjectKey("documents/12/legacy-uuid.pdf")).thenReturn(true);
        when(documents.existsByIdAndPartnerId(7L, 12L)).thenReturn(true);
        when(s3.listObjectsV2(any(ListObjectsV2Request.class))).thenAnswer(i -> {
            var request = (ListObjectsV2Request) i.getArgument(0);
            if (request.prefix().equals("pending/")) return page(false, null,
                    object("pending/active/license.pdf", old), object("pending/deleted/license.pdf", old));
            if (request.continuationToken() == null) return page(true, "next",
                    object("documents/12/7.pdf", old), object("documents/12/legacy-uuid.pdf", old),
                    object("documents/99/8.pdf", old), object("documents/99/9.pdf", recent));
            assertThat(request.continuationToken()).isEqualTo("next");
            return page(false, null, object("documents/99/10.pdf", old));
        });
        var deleted = captureDeletes(s3);
        service.cleanupExpiredPendingObjects();
        assertThat(deleted).containsExactly("pending/deleted/license.pdf");
        verify(s3).listObjectsV2(any(ListObjectsV2Request.class));
        assertThat(output.getOut()).contains("prefix=pending/ deleted=1 failed=0 completed=true");
        service.cleanupOrphanDocumentObjects();
        assertThat(deleted).containsExactly("pending/deleted/license.pdf", "documents/99/8.pdf", "documents/99/10.pdf");
        assertThat(output.getOut()).contains("prefix=documents/ deleted=2 failed=0 completed=true");
        // A remote copy can finish after profile cleanup; it is collected once old enough.
        doAnswer(i -> {
            var request = (ListObjectsV2Request) i.getArgument(0);
            return request.prefix().equals("documents/") ? page(false, null, object("documents/99/9.pdf", old))
                    : page(false, null);
        }).when(s3).listObjectsV2(any(ListObjectsV2Request.class));
        service.cleanupOrphanDocumentObjects();
        assertThat(deleted).contains("documents/99/9.pdf");
    }

    @Test
    void storageDeleteFailureIsRetriedOnNextSweep(CapturedOutput output) {
        var clients = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var service = configured(clients, s3, mock(PartnerDocumentRepository.class), mock(PartnerRegistrationDraftStore.class));
        when(s3.listObjectsV2(any(ListObjectsV2Request.class))).thenAnswer(i ->
                ((ListObjectsV2Request) i.getArgument(0)).prefix().equals("documents/")
                        ? page(false, null, object("documents/99/8.pdf", Instant.now().minusSeconds(7200)))
                        : page(false, null));
        doAnswer(i -> { throw new IllegalStateException("storage unavailable"); })
                .when(s3).deleteObject(anyConsumer());
        service.cleanupOrphanDocumentObjects();
        assertThat(output.getOut()).contains("prefix=documents/ deleted=0 failed=1 completed=true");
        var deleted = captureDeletes(s3);
        service.cleanupOrphanDocumentObjects();
        assertThat(deleted).containsExactly("documents/99/8.pdf");
        assertThat(output.getOut()).contains("prefix=documents/ deleted=1 failed=0 completed=true");
    }

    @Test
    void documentSweepOnlyListsDocumentsAndLogsProgressWhenLaterPageFails(CapturedOutput output) {
        var clients = mock(SupabaseStorageClientFactory.class);
        var s3 = mock(S3Client.class);
        var service = configured(clients, s3, mock(PartnerDocumentRepository.class), mock(PartnerRegistrationDraftStore.class));
        when(s3.listObjectsV2(any(ListObjectsV2Request.class))).thenAnswer(i -> {
            var request = (ListObjectsV2Request) i.getArgument(0);
            assertThat(request.prefix()).isEqualTo("documents/");
            if (request.continuationToken() != null) throw new IllegalStateException("storage unavailable");
            return page(true, "next", object("documents/99/8.pdf", Instant.now().minusSeconds(7200)));
        });
        var deleted = captureDeletes(s3);

        service.cleanupOrphanDocumentObjects();

        assertThat(deleted).containsExactly("documents/99/8.pdf");
        verify(s3, times(2)).listObjectsV2(any(ListObjectsV2Request.class));
        assertThat(output.getOut()).contains("prefix=documents/ deleted=1 failed=0 completed=false");
    }

    private PartnerDocumentStorageService configured(SupabaseStorageClientFactory clients, S3Client s3,
            PartnerDocumentRepository documents, PartnerRegistrationDraftStore drafts) {
        when(clients.createClient("ap-south-1", "access", "secret", "")).thenReturn(s3);
        var service = new PartnerDocumentStorageService(clients, documents, drafts);
        ReflectionTestUtils.setField(service, "region", "ap-south-1");
        ReflectionTestUtils.setField(service, "accessKeyId", "access");
        ReflectionTestUtils.setField(service, "secretAccessKey", "secret");
        ReflectionTestUtils.setField(service, "endpoint", "");
        ReflectionTestUtils.setField(service, "bucket", "partner-documents");
        return service;
    }

    private Consumer<DeleteObjectRequest.Builder> anyConsumer() {
        return any();
    }

    private List<String> captureDeletes(S3Client s3) {
        var deleted = new ArrayList<String>();
        doAnswer(i -> {
            Consumer<DeleteObjectRequest.Builder> configure = i.getArgument(0);
            var request = DeleteObjectRequest.builder(); configure.accept(request);
            assertThat(request.build().bucket()).isEqualTo("partner-documents");
            deleted.add(request.build().key());
            return null;
        }).when(s3).deleteObject(anyConsumer());
        return deleted;
    }

    private S3Object object(String key, Instant modified) {
        return S3Object.builder().key(key).lastModified(modified).build();
    }

    private ListObjectsV2Response page(boolean truncated, String next, S3Object... objects) {
        return ListObjectsV2Response.builder().contents(objects).isTruncated(truncated).nextContinuationToken(next).build();
    }
}
