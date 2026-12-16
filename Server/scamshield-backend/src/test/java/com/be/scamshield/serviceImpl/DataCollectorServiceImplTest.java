package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.service.ICommunitySignalService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DataCollectorServiceImplTest {

    @Mock ICommunitySignalService communitySignalService;
    @Mock ScamCategorieRepository scamCategoryRepository;

    @TempDir Path tempDir;

    private DataCollectorServiceImpl service;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-16T01:00:00Z"), ZoneOffset.UTC);
        service = new DataCollectorServiceImpl(communitySignalService, scamCategoryRepository, clock);
        ReflectionTestUtils.setField(service, "collectorDirPath", tempDir.toString());
    }

    @Test
    void triggerRunFailsWhenCleanedFileIsMissing() {
        DataCollectorRunRequest req = new DataCollectorRunRequest();
        req.setRunCrawler(false);

        assertThatThrownBy(() -> service.triggerRun(req, "MANUAL", 1L))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("cleaned_scam_phones.json");

        when(communitySignalService.countTotalSignals()).thenReturn(0L);
        when(communitySignalService.countRagSynced()).thenReturn(0L);
        DataCollectorStatusResponse status = service.getStatus();
        assertThat(status.getLastRunStatus()).isEqualTo("FAILED");
        assertThat(status.isRunning()).isFalse();
        assertThat(status.getTotalCleanedFileRecords()).isZero();
    }

    @Test
    void triggerRunFailsWhenCleanedFileHasMalformedOrNonArrayJson() throws Exception {
        Path cleanedFile = tempDir.resolve("output").resolve("cleaned").resolve("cleaned_scam_phones.json");
        Files.createDirectories(cleanedFile.getParent());
        Files.writeString(cleanedFile, "{invalid-json", StandardCharsets.UTF_8);

        DataCollectorRunRequest req = new DataCollectorRunRequest();
        req.setRunCrawler(false);

        assertThatThrownBy(() -> service.triggerRun(req, "MANUAL", 1L))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("JSON");

        Files.writeString(cleanedFile, "null", StandardCharsets.UTF_8);
        assertThatThrownBy(() -> service.triggerRun(req, "MANUAL", 1L))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("JSON");

        when(communitySignalService.countTotalSignals()).thenReturn(0L);
        when(communitySignalService.countRagSynced()).thenReturn(0L);
        assertThat(service.getStatus().getLastRunStatus()).isEqualTo("FAILED");
    }

    @Test
    void triggerRunSucceedsWhenCleanedFileIsValidEmptyJsonArray() throws Exception {
        Path cleanedFile = tempDir.resolve("output").resolve("cleaned").resolve("cleaned_scam_phones.json");
        Files.createDirectories(cleanedFile.getParent());
        Files.writeString(cleanedFile, "[]", StandardCharsets.UTF_8);

        DataCollectorRunRequest req = new DataCollectorRunRequest();
        req.setRunCrawler(false);

        when(communitySignalService.countTotalSignals()).thenReturn(0L);
        when(communitySignalService.countRagSynced()).thenReturn(0L);

        DataCollectorStatusResponse result = service.triggerRun(req, "MANUAL", 1L);

        assertThat(result.getLastRunStatus()).isEqualTo("SUCCESS");
        assertThat(result.getLastInsertedCount()).isZero();
        assertThat(result.getLastSkippedExistingCount()).isZero();
        assertThat(result.getTotalCleanedFileRecords()).isZero();
        verify(communitySignalService, never()).upsertFromCleanedRecords(any(), anyBoolean());
    }
}
