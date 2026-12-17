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
import java.nio.file.Paths;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;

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

    @Test
    void triggerRunRejectsUntrustedFacebookGroupUrlAndResetsRunningFlag() {
        DataCollectorRunRequest req = new DataCollectorRunRequest();
        req.setRunCrawler(true);
        req.setSite("facebook");
        req.setFacebookGroupUrl("https://evil.example/groups/phish");

        assertThatThrownBy(() -> service.triggerRun(req, "MANUAL", 1L))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("facebook.com");

        when(communitySignalService.countTotalSignals()).thenReturn(0L);
        when(communitySignalService.countRagSynced()).thenReturn(0L);
        DataCollectorStatusResponse status = service.getStatus();
        assertThat(status.isRunning()).isFalse();
        assertThat(status.getLastRunStatus()).isEqualTo("FAILED");
    }

    @Test
    void execCommandEnforcesTimeoutEvenWhenChildKeepsStdoutOpen() throws Exception {
        Path sleepJava = tempDir.resolve("HoldStdout.java");
        Files.writeString(sleepJava, """
                public class HoldStdout {
                    public static void main(String[] args) throws Exception {
                        System.out.println("started");
                        System.out.flush();
                        Thread.sleep(20000);
                    }
                }
                """, StandardCharsets.UTF_8);

        boolean isWindows = System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win");
        String javaBin = Paths.get(System.getProperty("java.home"), "bin", isWindows ? "java.exe" : "java").toString();

        Instant started = Instant.now();
        assertThatThrownBy(() -> service.execCommand(tempDir, List.of(javaBin, sleepJava.toString()), 1))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("vượt quá thời gian chờ");
        Duration elapsed = Duration.between(started, Instant.now());
        assertThat(elapsed.toSeconds()).isLessThan(10);
    }
}
