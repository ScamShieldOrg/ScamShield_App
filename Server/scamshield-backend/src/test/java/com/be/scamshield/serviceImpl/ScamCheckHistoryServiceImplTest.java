package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.response.ScamCheckHistoryItemResponse;
import com.be.scamshield.dto.response.ScamCheckHistoryResponse;
import com.be.scamshield.dto.response.ScamCheckRiskCountsResponse;
import com.be.scamshield.repository.CheckRequestRepository;
import com.be.scamshield.repository.ScamCheckHistoryRepository;
import com.be.scamshield.repository.ScamCheckHistoryRepository.RawCheckHistoryItem;
import com.be.scamshield.service.IProtectionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScamCheckHistoryServiceImplTest {

    @Mock
    private ScamCheckHistoryRepository scamCheckHistoryRepository;

    @Mock
    private CheckRequestRepository checkRequestRepository;

    @Mock
    private Clock applicationClock;

    @Mock
    private IProtectionService protectionService;

    @InjectMocks
    private ScamCheckHistoryServiceImpl service;

    private final LocalDateTime fixedNow = LocalDateTime.of(2025, 5, 16, 12, 0, 0);

    @BeforeEach
    void setUp() {
        lenient().when(applicationClock.getZone()).thenReturn(ZoneId.of("Asia/Ho_Chi_Minh"));
        lenient().when(applicationClock.instant()).thenReturn(fixedNow.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant());
    }

    @Test
    void getCheckHistoryMapsCanonicalTargetTypesAndCoreVerdicts() {
        Long userId = 1L;

        RawCheckHistoryItem phoneRow = new RawCheckHistoryItem(
                1L, LocalDateTime.of(2025, 5, 12, 14, 28, 11),
                "PHONE", "0912443882", "0912443882", "+84 912.443.882", "hash1",
                "PHONE", "0912443882", "+84 912.443.882",
                "Giả Mạo Viễn Thông", "VIEN_THONG", null,
                "DANGEROUS", "Lừa Đảo Nguy Cơ Cao", 98, true
        );

        RawCheckHistoryItem domainRow = new RawCheckHistoryItem(
                2L, LocalDateTime.of(2025, 5, 16, 9, 14, 2),
                "DOMAIN", "https://dichvucong-vneid.info", "dichvucong-vneid.info", "https://dichvucong-vneid.info", "hash2",
                "DOMAIN", "dichvucong-vneid.info", "https://dichvucong-vneid.info",
                "Giả Mạo VNeID", "MALWARE", null,
                "DANGEROUS", "Lừa Đảo Nguy Cơ Cao", 99, false
        );

        RawCheckHistoryItem messageWithPhoneIoc = new RawCheckHistoryItem(
                3L, LocalDateTime.of(2025, 5, 15, 18, 40, 55),
                "MESSAGE", "Goi ngay 0912443882 de nhan qua", "goi ngay 0912443882", "Goi ngay [NUMBER] de nhan qua", "hash3",
                "PHONE", "0912443882", "0912443882",
                null, null, null,
                "SAFE", "Rủi Ro Thấp", 3, false
        );

        RawCheckHistoryItem legacySuspiciousRow = new RawCheckHistoryItem(
                4L, LocalDateTime.of(2025, 5, 14, 21, 5, 18),
                "MESSAGE", "Viec nhe luong cao", "viec nhe luong cao", "Viec nhe luong cao", "hash4",
                null, null, null,
                null, null, null,
                "SUSPICIOUS", "Nghi Vấn Rủi Ro", 68, false
        );

        RawCheckHistoryItem bankRow = new RawCheckHistoryItem(
                5L, LocalDateTime.of(2025, 5, 13, 11, 22, 40),
                "BANK_ACCOUNT", "104889201992", "104889201992", "104889201992", "hash5",
                "BANK_ACCOUNT", "104889201992", "104889201992",
                null, null, null,
                "UNKNOWN", "Chưa Đủ Dữ Liệu", 15, false
        );

        when(scamCheckHistoryRepository.countFilteredHistory(eq(userId), any(), any(), any(), any(), any()))
                .thenReturn(5L);
        when(scamCheckHistoryRepository.findFilteredHistory(eq(userId), any(), any(), any(), any(), any(), anyInt(), anyLong()))
                .thenReturn(List.of(phoneRow, domainRow, messageWithPhoneIoc, legacySuspiciousRow, bankRow));
        when(scamCheckHistoryRepository.getRiskCounts(userId))
                .thenReturn(ScamCheckRiskCountsResponse.builder()
                        .all(5L).dangerous(2L).suspicious(0L).safe(1L).unknown(2L)
                        .build());

        ScamCheckHistoryResponse response = service.getCheckHistory(userId, null, "30_days", "all", "ALL", PageRequest.of(0, 10));

        assertThat(response.getItems().getData()).hasSize(5);

        ScamCheckHistoryItemResponse item1 = response.getItems().getData().get(0);
        assertThat(item1.getTimestamp()).isEqualTo("12/05/2025 • 14:28:11");
        assertThat(item1.getTargetType()).isEqualTo("PHONE");
        assertThat(item1.getCategory()).isEqualTo("Số điện thoại");
        assertThat(item1.getTargetValue()).isEqualTo("+84 912.443.882");
        assertThat(item1.getIsRetroactive()).isTrue();
        assertThat(item1.getVerdictStatus()).isEqualTo("DANGEROUS");
        assertThat(item1.getRiskScore()).isEqualTo(98);

        ScamCheckHistoryItemResponse item2 = response.getItems().getData().get(1);
        assertThat(item2.getTargetType()).isEqualTo("URL");
        assertThat(item2.getCategory()).isEqualTo("Đường dẫn (URL)");
        assertThat(item2.getVerdictStatus()).isEqualTo("DANGEROUS");

        // MESSAGE check with extracted PHONE IOC stays MESSAGE and keeps masked message text
        ScamCheckHistoryItemResponse item3 = response.getItems().getData().get(2);
        assertThat(item3.getTargetType()).isEqualTo("MESSAGE");
        assertThat(item3.getCategory()).isEqualTo("Tin nhắn");
        assertThat(item3.getTargetValue()).isEqualTo("Goi ngay [NUMBER] de nhan qua");
        assertThat(item3.getVerdictStatus()).isEqualTo("SAFE");

        // Legacy SUSPICIOUS collapses into UNKNOWN
        ScamCheckHistoryItemResponse item4 = response.getItems().getData().get(3);
        assertThat(item4.getTargetType()).isEqualTo("MESSAGE");
        assertThat(item4.getCategory()).isEqualTo("Tin nhắn");
        assertThat(item4.getVerdictStatus()).isEqualTo("UNKNOWN");
        assertThat(item4.getVerdictLabel()).isEqualTo("Chưa Đủ Dữ Liệu");

        ScamCheckHistoryItemResponse item5 = response.getItems().getData().get(4);
        assertThat(item5.getTargetType()).isEqualTo("BANK_ACCOUNT");
        assertThat(item5.getCategory()).isEqualTo("Tài khoản ngân hàng");
        assertThat(item5.getVerdictStatus()).isEqualTo("UNKNOWN");

        assertThat(response.getRiskCounts().getAll()).isEqualTo(5L);
        assertThat(response.getRiskCounts().getDangerous()).isEqualTo(2L);
        assertThat(response.getRiskCounts().getSafe()).isEqualTo(1L);
        assertThat(response.getRiskCounts().getUnknown()).isEqualTo(2L);
    }

    @Test
    void getRiskCountsCallsRepositoryProperly() {
        Long userId = 1L;
        when(scamCheckHistoryRepository.getRiskCounts(userId))
                .thenReturn(ScamCheckRiskCountsResponse.builder()
                        .all(29L).dangerous(14L).suspicious(0L).safe(11L).unknown(4L)
                        .build());

        ScamCheckRiskCountsResponse counts = service.getRiskCounts(userId);

        assertThat(counts.getAll()).isEqualTo(29L);
        assertThat(counts.getDangerous()).isEqualTo(14L);
        assertThat(counts.getSafe()).isEqualTo(11L);
        assertThat(counts.getUnknown()).isEqualTo(4L);
    }

    @Test
    void deleteHistoryItemsCallsRepositorySoftDelete() {
        Long userId = 1L;
        List<Long> ids = List.of(1L, 2L, 3L);

        service.deleteHistoryItems(userId, ids);

        verify(protectionService).removeSyncedMessages(userId, ids);
        verify(checkRequestRepository).softDeleteByIds(eq(userId), eq(ids));
    }

    @Test
    void historySnippetAndTargetReadMaskedDataOnlyAndNeverExposeRawInput() {
        Long userId = 1L;
        RawCheckHistoryItem maskedRow = new RawCheckHistoryItem(
                10L, LocalDateTime.of(2025, 5, 16, 10, 0, 0),
                "MESSAGE", "OTP: 1234", "OTP: 1234", "OTP: [OTP]", "hash10",
                null, null, null,
                null, null, null,
                "UNKNOWN", "Chưa Đủ Dữ Liệu", null, false
        );
        RawCheckHistoryItem redactedRow = new RawCheckHistoryItem(
                11L, LocalDateTime.of(2025, 5, 16, 10, 5, 0),
                "MESSAGE", "OTP: 9999", "OTP: 9999", null, "hash11",
                null, null, null,
                null, null, null,
                "UNKNOWN", "Chưa Đủ Dữ Liệu", null, false
        );

        when(scamCheckHistoryRepository.countFilteredHistory(eq(userId), any(), any(), any(), any(), any()))
                .thenReturn(2L);
        when(scamCheckHistoryRepository.findFilteredHistory(eq(userId), any(), any(), any(), any(), any(), anyInt(), anyLong()))
                .thenReturn(List.of(maskedRow, redactedRow));
        when(scamCheckHistoryRepository.getRiskCounts(userId))
                .thenReturn(ScamCheckRiskCountsResponse.builder().all(2L).unknown(2L).build());

        ScamCheckHistoryResponse response = service.getCheckHistory(userId, null, "30_days", "all", "ALL", PageRequest.of(0, 10));

        ScamCheckHistoryItemResponse first = response.getItems().getData().get(0);
        assertThat(first.getSnippet()).isEqualTo("OTP: [OTP]");
        assertThat(first.getTargetValue()).isEqualTo("OTP: [OTP]");

        ScamCheckHistoryItemResponse second = response.getItems().getData().get(1);
        assertThat(second.getSnippet()).isEqualTo("N/A").doesNotContain("9999");
        assertThat(second.getTargetValue()).isEqualTo("N/A").doesNotContain("9999");
    }
}
