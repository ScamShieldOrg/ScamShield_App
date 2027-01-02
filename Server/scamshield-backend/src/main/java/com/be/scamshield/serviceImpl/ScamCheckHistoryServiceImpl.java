package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.response.ScamCheckHistoryItemResponse;
import com.be.scamshield.dto.response.ScamCheckHistoryResponse;
import com.be.scamshield.dto.response.ScamCheckRiskCountsResponse;
import com.be.scamshield.repository.CheckRequestRepository;
import com.be.scamshield.repository.ScamCheckHistoryRepository;
import com.be.scamshield.repository.ScamCheckHistoryRepository.RawCheckHistoryItem;
import com.be.scamshield.service.IProtectionService;
import com.be.scamshield.service.IScamCheckHistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class ScamCheckHistoryServiceImpl implements IScamCheckHistoryService {

    private final ScamCheckHistoryRepository scamCheckHistoryRepository;
    private final CheckRequestRepository checkRequestRepository;
    private final Clock applicationClock;
    private final IProtectionService protectionService;

    private static final DateTimeFormatter TIMESTAMP_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy • HH:mm:ss");

    @Override
    @Transactional(readOnly = true)
    public ScamCheckHistoryResponse getCheckHistory(
            Long userId,
            String search,
            String timeRange,
            String targetType,
            String riskStatus,
            Pageable pageable) {

        LocalDateTime now = LocalDateTime.now(applicationClock);

        long totalItems = scamCheckHistoryRepository.countFilteredHistory(
                userId, search, timeRange, targetType, riskStatus, now);

        int pageSize = pageable.getPageSize();
        int pageNumber = pageable.getPageNumber();
        long offset = (long) pageNumber * pageSize;

        List<RawCheckHistoryItem> rawItems = scamCheckHistoryRepository.findFilteredHistory(
                userId, search, timeRange, targetType, riskStatus, now, pageSize, offset);

        List<ScamCheckHistoryItemResponse> items = rawItems.stream()
                .map(this::mapToItemResponse)
                .toList();

        int totalPages = pageSize > 0 ? (int) Math.ceil((double) totalItems / pageSize) : 0;

        PaginatedResponse<ScamCheckHistoryItemResponse> paginated = new PaginatedResponse<>();
        paginated.setData(items);
        paginated.setCurrentPage(pageNumber);
        paginated.setPageSize(pageSize);
        paginated.setTotalItems(totalItems);
        paginated.setTotalPages(totalPages);
        paginated.setHasNext(pageNumber < totalPages - 1);
        paginated.setHasPrevious(pageNumber > 0);

        ScamCheckRiskCountsResponse riskCounts = getRiskCounts(userId);
        String periodLabel = "trong Tháng " + now.getMonthValue() + "/" + now.getYear();

        return ScamCheckHistoryResponse.builder()
                .items(paginated)
                .riskCounts(riskCounts)
                .periodLabel(periodLabel)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public ScamCheckRiskCountsResponse getRiskCounts(Long userId) {
        return scamCheckHistoryRepository.getRiskCounts(userId);
    }

    @Override
    @Transactional
    public void deleteHistoryItems(Long userId, List<Long> ids) {
        if (ids != null && !ids.isEmpty()) {
            protectionService.removeSyncedMessages(userId, ids);
            checkRequestRepository.softDeleteByIds(userId, ids);
        }
    }

    private ScamCheckHistoryItemResponse mapToItemResponse(RawCheckHistoryItem raw) {
        String timestamp = raw.createdAt() != null ? raw.createdAt().format(TIMESTAMP_FORMATTER) : "";
        String targetType = resolveTargetType(raw);
        String targetValue = resolveTargetValue(raw, targetType);
        String snippet = resolveSnippet(raw, targetValue);
        String category = resolveCategory(targetType);
        String verdictStatus = resolveVerdictStatus(raw.verdictStatus());
        String verdictLabel = resolveVerdictLabel(raw.verdictLabel(), verdictStatus);

        return ScamCheckHistoryItemResponse.builder()
                .id(raw.id() != null ? raw.id().toString() : "")
                .timestamp(timestamp)
                .isRetroactive(raw.isRetroactive())
                .targetType(targetType)
                .targetValue(targetValue)
                .targetDetail(null)
                .snippet(snippet)
                .category(category)
                .verdictLabel(verdictLabel)
                .verdictStatus(verdictStatus)
                .riskScore(raw.riskScore())
                .decidedByStage(raw.decidedByStage())
                .build();
    }

    private String resolveTargetType(RawCheckHistoryItem raw) {
        String primary = raw.inputType() != null && !raw.inputType().isBlank()
                ? raw.inputType()
                : raw.indicatorType();
        if (primary != null && !primary.isBlank()) {
            return switch (primary.trim().toUpperCase(Locale.ROOT)) {
                case "PHONE" -> "PHONE";
                case "URL", "DOMAIN" -> "URL";
                case "BANK_ACCOUNT" -> "BANK_ACCOUNT";
                default -> "MESSAGE";
            };
        }
        String fallbackVal = raw.maskedInput() != null ? raw.maskedInput().trim() : "";
        if (fallbackVal.startsWith("http://") || fallbackVal.startsWith("https://")) {
            return "URL";
        }
        if (fallbackVal.startsWith("+84") || (fallbackVal.length() >= 10 && fallbackVal.matches("^[0-9+.\\s-]+$"))) {
            return "PHONE";
        }
        if (fallbackVal.toUpperCase(Locale.ROOT).contains("STK") || fallbackVal.toUpperCase(Locale.ROOT).contains("BANK")) {
            return "BANK_ACCOUNT";
        }
        return "MESSAGE";
    }

    private String resolveTargetValue(RawCheckHistoryItem raw, String targetType) {
        if ("MESSAGE".equals(targetType)) {
            if (raw.maskedInput() != null && !raw.maskedInput().isBlank()) {
                return raw.maskedInput();
            }
        }
        if (raw.indicatorDisplay() != null && !raw.indicatorDisplay().isBlank()) {
            return raw.indicatorDisplay();
        }
        if (raw.indicatorValue() != null && !raw.indicatorValue().isBlank()) {
            return raw.indicatorValue();
        }
        if (raw.maskedInput() != null && !raw.maskedInput().isBlank()) {
            return raw.maskedInput();
        }
        return "N/A";
    }

    private String resolveSnippet(RawCheckHistoryItem raw, String targetValue) {
        if (raw.maskedInput() != null && !raw.maskedInput().isBlank()) {
            return raw.maskedInput();
        }
        return targetValue;
    }

    private String resolveCategory(String targetType) {
        return switch (targetType) {
            case "PHONE" -> "Số điện thoại";
            case "URL" -> "Đường dẫn (URL)";
            case "BANK_ACCOUNT" -> "Tài khoản ngân hàng";
            default -> "Tin nhắn";
        };
    }

    private String resolveVerdictStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return "UNKNOWN";
        }
        return switch (rawStatus.trim().toUpperCase(Locale.ROOT)) {
            case "DANGEROUS", "SCAM_RISK" -> "DANGEROUS";
            case "SAFE", "LOW_RISK" -> "SAFE";
            default -> "UNKNOWN";
        };
    }

    private String resolveVerdictLabel(String rawLabel, String verdictStatus) {
        if ("UNKNOWN".equals(verdictStatus)) {
            return "Chưa Đủ Dữ Liệu";
        }
        if (rawLabel != null && !rawLabel.isBlank()) {
            return rawLabel;
        }
        return switch (verdictStatus) {
            case "DANGEROUS" -> "Lừa Đảo Nguy Cơ Cao";
            case "SAFE" -> "Rủi Ro Thấp";
            default -> "Chưa Đủ Dữ Liệu";
        };
    }
}
