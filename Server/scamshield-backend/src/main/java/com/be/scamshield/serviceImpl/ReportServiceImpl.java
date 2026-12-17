package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ReportEvidenceType;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.PartnerVerificationStatus;
import static com.be.scamshield.util.ReportEvidenceTypeResolver.resolveEvidenceType;
import com.be.scamshield.external.SupabaseStorageService;
import org.springframework.context.ApplicationEventPublisher;
import com.be.scamshield.constant.EvidenceAnalysisStatus;
import com.be.scamshield.constant.VietnamProvince;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.DisputeStatus;

import com.be.scamshield.dto.request.CreateReportRequest;
import com.be.scamshield.dto.request.PresignedUrlRequest;
import com.be.scamshield.dto.response.PresignedUrlResponse;
import com.be.scamshield.dto.response.ReportEvidenceResponse;
import com.be.scamshield.dto.response.ReportResponse;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.QuotaPolicy;
import com.be.scamshield.entity.ReportEvidence;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.DisputeRepository;
import com.be.scamshield.repository.ReportEvidenceRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.QuotaPolicyRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IReportService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.repository.AudioRecordingRepository;

import java.time.LocalDateTime;
import java.nio.charset.StandardCharsets;
import com.be.scamshield.config.ReportPrivacyProperties;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.GeneralSecurityException;
import java.util.HexFormat;
import java.util.HashMap;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class ReportServiceImpl implements IReportService {
    private final ReportPrivacyProperties reportPrivacyProperties;


    private final ApplicationEventPublisher events;
    private final ReportRepository reportRepository;
    private final QuotaPolicyRepository quotaPolicies;
    private final ReportEvidenceRepository reportEvidenceRepository;
    private final IndicatorRepository indicatorRepository;
    private final ConfirmedIndicatorRepository confirmedIndicators;
    private final DisputeRepository disputes;
    private final WhitelistEntryRepository whitelistEntries;
    private final ScamCategorieRepository scamCategorieRepository;
    private final UserRepository userRepository;
    private final SupabaseStorageService supabaseStorageService;
    private final ReportAssignmentService reviewAssignments;
    private final EvidenceAnalysisQueueService evidenceAnalysis;
    private final AudioRecordingRepository audioRecordings;

    @Value("${app.report.submission-limit.per-five-minutes:3}")
    private int reportsPerFiveMinutes = 3;

    @Value("${app.report.submission-limit.per-day:10}")
    private int reportsPerDay = 10;

    @Override
    public PresignedUrlResponse createEvidenceUploadUrl(PresignedUrlRequest request, UserPrincipal currentUser) {
        resolveReporterUser(currentUser);
        String fileName = request.getFileName().strip();
        String expectedContentType = switch (resolveEvidenceType(null, fileName, null)) {
            case JPG -> "image/jpeg";
            case PNG -> "image/png";
            case PDF -> "application/pdf";
            case AUDIO -> throw new BadRequestException("Bản ghi âm phải được gắn qua audioRecordingId");
        };
        if (!expectedContentType.equals(request.getContentType())) {
            throw new BadRequestException("Loại MIME không khớp định dạng tệp minh chứng");
        }
        return supabaseStorageService.generatePresignedUploadUrl(fileName, expectedContentType, currentUser.getId());
    }

    @Override
    @Transactional
    public ReportResponse createReport(CreateReportRequest request, List<MultipartFile> files, UserPrincipal currentUser) {
        return createReport(request, files, List.of(), currentUser);
    }

    @Override
    @Transactional
    public ReportResponse createReport(CreateReportRequest request, List<MultipartFile> files, List<MultipartFile> originals, UserPrincipal currentUser) {
        // Check ownership before creating indicators/reports, uploading files, or awarding points.
        User reporterUser = resolveReporterUser(currentUser);
        String regionCode = StringUtils.hasText(request.getRegionCode()) ? request.getRegionCode().strip() : null;
        if (regionCode == null || VietnamProvince.fromCode(regionCode).isEmpty()) {
            throw new BadRequestException("Mã tỉnh/thành không hợp lệ; vui lòng chọn từ danh sách tỉnh/thành");
        }
        IndicatorType reportType = IndicatorType.fromStoredValue(request.getThreatType())
                .orElseThrow(() -> new BadRequestException("Loại đối tượng báo cáo không được hỗ trợ"));
        if (reportType == IndicatorType.PHONE
                && StringUtils.hasText(reporterUser.getPhoneNumber())
                && normalizePhoneForOwnershipCheck(reporterUser.getPhoneNumber())
                        .equals(normalizePhoneForOwnershipCheck(request.getTargetIdentifier()))) {
            throw new BadRequestException("Không thể tự báo cáo chính mình.");
        }

        files = files == null ? List.of() : files;
        if (files.isEmpty() && request.getAudioRecordingId() == null) {
            throw new BadRequestException("Vui lòng tải lên ít nhất một tệp bằng chứng hoặc đính kèm bản ghi âm");
        }
        var originalIndexes = request.getOriginalImageIndexes() == null
                ? List.<Integer>of() : request.getOriginalImageIndexes();
        var originalsByIndex = new HashMap<Integer, MultipartFile>();
        if (originalIndexes.size() != originals.size()) {
            throw new BadRequestException("Danh sách ảnh gốc không hợp lệ");
        }
        for (int i = 0; i < originals.size(); i++) {
            Integer index = originalIndexes.get(i);
            MultipartFile original = originals.get(i);
            if (index == null || index < 0 || index >= files.size() || original == null || original.isEmpty()
                    || originalsByIndex.putIfAbsent(index, original) != null) {
                throw new BadRequestException("Danh sách ảnh gốc không hợp lệ");
            }
        }
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                throw new BadRequestException("Tệp bằng chứng không được rỗng");
            }
            resolveEvidenceType(null, file.getOriginalFilename(), null);
        }
        for (var entry : originalsByIndex.entrySet()) {
            if (resolveEvidenceType(null, entry.getValue().getOriginalFilename(), null) == ReportEvidenceType.PDF
                    || resolveEvidenceType(null, files.get(entry.getKey()).getOriginalFilename(), null) == ReportEvidenceType.PDF) {
                throw new BadRequestException("Minh chứng gốc phải là tệp ảnh");
            }
        }

        // 1. Resolve & normalize target indicator
        String target = request.getTargetIdentifier();
        String legacyValue = target.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
        String normalizedValue = switch (reportType) {
            case PHONE -> normalizePhoneForOwnershipCheck(target);
            case URL -> normalizeReportUrl(target);
            case BANK_ACCOUNT -> target.replaceAll("[\\s\\p{Z}]+", "").toUpperCase(Locale.ROOT);
        };
        if (!StringUtils.hasText(normalizedValue)) {
            throw new BadRequestException("Đối tượng báo cáo không hợp lệ");
        }
        List<String> targetValues = legacyIndicatorValues(reportType, normalizedValue, legacyValue);
        targetValues.add(normalizedValue);
        // Serialize the quota check and insert for this reporter even across different targets.
        indicatorRepository.lockIdentifier("report-submission:" + reporterUser.getId());
        indicatorRepository.lockIdentifier(reportType + ":" + normalizedValue);
        List<Long> matchingIds = indicatorRepository
                .lockMatchingIndicators(reportType, targetValues)
                .stream().map(Indicator::getId).toList();
        if (!matchingIds.isEmpty()) {
            if (!confirmedIndicators.findActiveForCheck(matchingIds, LocalDateTime.now()).isEmpty()) {
                throw new BadRequestException("Đối tượng này đã có trong danh sách cảnh báo (blacklist).");
            }
            if (disputes.existsByConfirmedIndicator_Indicator_IdInAndStatusNot(matchingIds, DisputeStatus.DRAFT)) {
                throw new BadRequestException("Đối tượng này đã có hồ sơ khiếu nại được nộp.");
            }
        }
        if (!matchingIds.isEmpty() && !whitelistEntries.findVerifiedForCheck(
                matchingIds, PartnerVerificationStatus.VERIFIED, LocalDateTime.now()).isEmpty()) {
            throw new BadRequestException("Đối tượng này thuộc danh sách tin cậy (whitelist) đang có hiệu lực. Hiện tại bạn không thể gửi báo cáo về đối tượng này.");
        }

        if (!matchingIds.isEmpty()) {
            reportRepository.findFirstByReporterUser_IdAndIndicator_IdInAndStatusInOrderByIdDesc(
                    reporterUser.getId(), matchingIds, List.of(ReportStatus.PENDING, ReportStatus.IN_REVIEW))
                    .ifPresent(existing -> {
                        throw new BadRequestException("Bạn đã có báo cáo " + formatReportCode(existing.getId())
                                + " đang được xem xét cho đối tượng này. Hãy theo dõi hồ sơ trong Báo cáo của tôi.");
                    });

            List<String> uploadedFileHashes = collectFileHashes(files);
            if (!uploadedFileHashes.isEmpty()
                    && reportEvidenceRepository.existsByReport_ReporterUser_IdAndReport_Indicator_IdInAndReport_StatusAndFileHashIn(
                            reporterUser.getId(), matchingIds, ReportStatus.REJECTED, uploadedFileHashes)) {
                throw new BadRequestException(
                        "Bạn đã gửi báo cáo cho đối tượng này với cùng tệp bằng chứng đã bị từ chối trước đó. Vui lòng cung cấp bằng chứng mới.");
            }

            String normalizedDescription = normalizeDescription(request.getDescription());
            if (StringUtils.hasText(normalizedDescription)) {
                boolean sameRejectedDescription = reportRepository
                        .findByReporterUser_IdAndIndicator_IdInAndStatusOrderByIdDesc(
                                reporterUser.getId(), matchingIds, ReportStatus.REJECTED)
                        .stream()
                        .map(Report::getDescription)
                        .map(this::normalizeDescription)
                        .anyMatch(normalizedDescription::equals);
                if (sameRejectedDescription) {
                    throw new BadRequestException(
                            "Nội dung báo cáo giống hệt báo cáo đã bị từ chối trước đó. Vui lòng cập nhật thông tin mới hoặc bổ sung chi tiết cụ thể hơn.");
                }
            }
        }

        LocalDateTime submittedAt = LocalDateTime.now();
        AudioRecording audio = null;
        if (request.getAudioRecordingId() != null) {
            audio = audioRecordings.findLockedByIdAndUserId(request.getAudioRecordingId(), reporterUser.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
            if (audio.getStatus() != AudioRecordingStatus.READY
                    || !StringUtils.hasText(audio.getStorageKey())) {
                throw new BadRequestException("Bản ghi âm chưa sẵn sàng");
            }
            if (reportType != IndicatorType.PHONE || !StringUtils.hasText(audio.getCallerNumber())
                    || !normalizedValue.equals(normalizePhoneForOwnershipCheck(audio.getCallerNumber()))) {
                throw new BadRequestException("Số điện thoại của bản ghi âm không khớp với báo cáo");
            }
        }
        if (audio != null && !matchingIds.isEmpty()
                && reportRepository.existsByReporterUser_IdAndIndicator_IdInAndStatusAndAudioRecording_Id(
                        reporterUser.getId(), matchingIds, ReportStatus.REJECTED, audio.getId())) {
            throw new BadRequestException(
                    "Bạn đã gửi báo cáo cho đối tượng này với cùng bản ghi âm đã bị từ chối trước đó. Vui lòng cung cấp bằng chứng mới.");
        }
        enforceSubmissionLimit(reporterUser, submittedAt);

        Indicator indicator = indicatorRepository
                .findFirstByTypeAndNormalizedValueOrderByIdAsc(reportType, normalizedValue)
                .or(() -> indicatorRepository.findFirstByTypeAndNormalizedValueInOrderByIdAsc(
                        reportType, legacyIndicatorValues(reportType, normalizedValue, legacyValue)))
                .orElseGet(() -> {
                    Indicator newIndicator = Indicator.builder()
                            .type(reportType)
                            .normalizedValue(normalizedValue)
                            .displayValue(request.getTargetIdentifier())
                            .firstSeenAt(LocalDateTime.now())
                            .lastSeenAt(LocalDateTime.now())
                            .createdAt(LocalDateTime.now())
                            .updatedAt(LocalDateTime.now())
                            .build();
                    return indicatorRepository.save(newIndicator);
                });

        // 2. Resolve Scam Category
        ScamCategory category = resolveCategory(request.getCategory());

        // 4. Create & Save Report Entity
        ServletRequestAttributes attributes = RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes servletAttributes
                ? servletAttributes : null;
        String clientIp = attributes != null ? attributes.getRequest().getRemoteAddr() : null;
        Report report = Report.builder()
                .ipHash(hashClientSignal(clientIp))
                .reporterUser(reporterUser)
                .indicator(indicator)
                .category(category)
                .regionCode(VietnamProvince.fromCode(regionCode).orElseThrow())
                .description(request.getDescription())
                .reportedMessage(StringUtils.hasText(request.getReportedMessage()) ? request.getReportedMessage() : null)
                .status(ReportStatus.PENDING)

                .createdAt(submittedAt)
                .updatedAt(submittedAt)
                .build();

        Report savedReport = reportRepository.save(report);
        if (audio != null) {
            reportEvidenceRepository.save(ReportEvidence.builder()
                    .report(savedReport)
                    .evidenceType(ReportEvidenceType.AUDIO)
                    .audioRecording(audio)
                    .createdAt(submittedAt)
                    .build());
        }

        // 5. Process Evidence Attachments (Direct Multipart Files Uploaded to Supabase Storage)
        List<ReportEvidence> evidenceList = new ArrayList<>();
        List<String> uploadedKeys = new ArrayList<>();

        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != TransactionSynchronization.STATUS_COMMITTED) {
                        for (String key : uploadedKeys) {
                            try {
                                supabaseStorageService.deleteFile(key);
                            } catch (Exception e) {
                                log.warn("Failed to delete orphaned file on rollback [key={}]: {}", key, e.getMessage());
                            }
                        }
                    }
                }
            });
        }

        try {
            if (files != null && !files.isEmpty()) {
                for (int index = 0; index < files.size(); index++) {
                    MultipartFile file = files.get(index);
                    if (!file.isEmpty()) {
                        ReportEvidenceType evidenceType = resolveEvidenceType(null, file.getOriginalFilename(), null);
                        SupabaseStorageService.UploadResult uploadResult = supabaseStorageService.uploadFile(file, "evidences");
                        uploadedKeys.add(uploadResult.objectKey());
                        ReportEvidence evidence = ReportEvidence.builder()
                                .report(savedReport)
                                .evidenceType(evidenceType)
                                .fileName(file.getOriginalFilename())
                                .fileUrl(uploadResult.fileUrl())
                                .fileHash(uploadResult.fileHash())
                                .createdAt(LocalDateTime.now())
                                .build();
                        MultipartFile original = originalsByIndex.get(index);
                        if (original != null) {
                            var stored = supabaseStorageService.uploadFile(original, "evidences");
                            uploadedKeys.add(stored.objectKey());
                            var originalType = resolveEvidenceType(null, original.getOriginalFilename(), null);
                            evidence.setOriginalImage(new ReportEvidence.OriginalImage(
                                    stored.fileUrl(), original.getOriginalFilename(), stored.fileHash(), originalType));
                        }
                        evidenceAnalysis.prepare(evidence, uploadResult.objectKey());
                        evidenceList.add(reportEvidenceRepository.save(evidence));
                        if (evidence.getAnalysisStatus() == EvidenceAnalysisStatus.PENDING) {
                            events.publishEvent(new EvidenceAnalysisRequested(evidence.getId()));
                        }
                    }
                }
            }
        } catch (Exception e) {
            if (!TransactionSynchronizationManager.isActualTransactionActive()) {
                for (String key : uploadedKeys) {
                    try {
                        supabaseStorageService.deleteFile(key);
                    } catch (Exception ex) {
                        log.warn("Failed to delete orphaned file on error [key={}]: {}", key, ex.getMessage());
                    }
                }
            }
            throw e;
        }

        // Reputation is awarded only after a moderator approves the report.
        reviewAssignments.assignPendingReports();
        return mapToResponse(savedReport, evidenceList, 0, audio != null);
    }

    @Override
    @Transactional(readOnly = true)
    public ReportResponse getReportById(Long id, UserPrincipal currentUser) {
        if (currentUser == null || currentUser.getId() == null) throw new UnauthorizedException("Vui lòng đăng nhập để xem báo cáo");
        if (id == null || id <= 0) throw new BadRequestException("ID báo cáo phải là số nguyên dương");
        Report report = reportRepository.findByIdAndReporterUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy báo cáo hoặc bạn không có quyền truy cập"));
        List<ReportEvidence> evidences = reportEvidenceRepository.findByReportId(id);
        return mapToResponse(report, evidences, 0,
                reportEvidenceRepository.findReportsWithAttachedAudio(List.of(id)).contains(id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<ReportResponse> getMyReports(UserPrincipal currentUser) {
        User user = resolveReporterUser(currentUser);
        List<Report> reports = reportRepository.findByReporterUserIdOrderByCreatedAtDesc(user.getId());
        var attachedAudio = reportEvidenceRepository.findReportsWithAttachedAudio(reports.stream().map(Report::getId).toList());
        return reports.stream().map(r -> {
            List<ReportEvidence> evidences = reportEvidenceRepository.findByReportId(r.getId());
            return mapToResponse(r, evidences, 0, attachedAudio.contains(r.getId()));
        }).toList();
    }

    private List<String> legacyIndicatorValues(IndicatorType type, String normalized, String submitted) {
        List<String> values = new ArrayList<>();
        if (type == IndicatorType.URL) {
            for (String prefix : List.of("", "http://", "https://")) {
                values.add(prefix + normalized);
                if (!normalized.matches(".*[/#?].*")) {
                    values.add(prefix + normalized + "/");
                }
            }
            return values;
        }
        values.add(submitted);
        if (type == IndicatorType.PHONE && normalized.matches("0[0-9]{9}")) {
            String nationalNumber = normalized.substring(1);
            values.addAll(List.of("+84" + nationalNumber, "0084" + nationalNumber, "84" + nationalNumber));
        }
        return values;
    }

    private String normalizeReportUrl(String target) {
        String url = target.strip().replaceFirst("(?i)^https?://", "");
        String[] parts = url.split("(?=[/#?])", 2);
        String authority = parts[0].toLowerCase(Locale.ROOT);
        return parts.length == 1 || parts[1].equals("/") ? authority : authority + parts[1];
    }

    private String normalizePhoneForOwnershipCheck(String phone) {
        if (!StringUtils.hasText(phone)) return "";
        String normalized = phone.replaceAll("[\\s\\p{Z}().-]", "");
        if (normalized.startsWith("+84")) {
            normalized = normalized.substring(3);
        } else if (normalized.startsWith("0084")) {
            normalized = normalized.substring(4);
        } else if (normalized.startsWith("84") && (normalized.length() == 11
                || (normalized.length() == 12 && normalized.charAt(2) == '0'))) {
            normalized = normalized.substring(2);
        } else {
            return normalized;
        }
        return normalized.startsWith("0") ? normalized : "0" + normalized;
    }

    private ScamCategory resolveCategory(String categoryInput) {
        if (!StringUtils.hasText(categoryInput)) {
            return getFallbackCategory();
        }

        return scamCategorieRepository.findByCode(categoryInput)
                .orElseGet(() -> scamCategorieRepository.findByName(categoryInput)
                        .orElseGet(this::getFallbackCategory));
    }

    private ScamCategory getFallbackCategory() {
        return scamCategorieRepository.findAll().stream().findFirst()
                .orElseGet(() -> scamCategorieRepository.save(ScamCategory.builder()
                        .code("OTHER")
                        .name("Lừa đảo khác")
                        .description("Các hình thức lừa đảo chưa phân loại")
                        .version(1)
                        .isActive(true)
                        .createdAt(LocalDateTime.now())
                        .updatedAt(LocalDateTime.now())
                        .build()));
    }

    private void enforceSubmissionLimit(User reporter, LocalDateTime now) {
        Long reporterId = reporter.getId();
        var rank = reporter.getReputationRank();
        int dailyLimit = (rank == null ? Optional.<QuotaPolicy>empty() : quotaPolicies.findByRankId(rank.getId()))
                .map(QuotaPolicy::getMaxReportsPerDay)
                .filter(limit -> limit >= 0)
                .or(() -> quotaPolicies.findByNameIgnoreCase("REGISTERED_USER")
                        .map(QuotaPolicy::getMaxReportsPerDay).filter(limit -> limit >= 0))
                .orElse(reportsPerDay);
        if (reportRepository.countByReporterUserIdAndCreatedAtAfter(reporterId, now.minusHours(24)) >= dailyLimit) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã đạt giới hạn " + dailyLimit + " báo cáo trong 24 giờ. Vui lòng thử lại sau.");
        }
        if (reportRepository.countByReporterUserIdAndCreatedAtAfter(reporterId, now.minusMinutes(5)) >= reportsPerFiveMinutes) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã đạt giới hạn " + reportsPerFiveMinutes + " báo cáo trong 5 phút. Vui lòng thử lại sau vài phút.");
        }
    }

    private String formatReportCode(Long id) {
        return String.format("#RPT-%04d", id);
    }

    private User resolveReporterUser(UserPrincipal currentUser) {
        if (currentUser == null || currentUser.getId() == null) {
            throw new UnauthorizedException("Vui lòng đăng nhập để thực hiện chức năng này.");
        }
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new UnauthorizedException("Không tìm thấy thông tin tài khoản người dùng đăng nhập."));
        if ("SUSPENDED".equalsIgnoreCase(user.getStatus()) || "BANNED".equalsIgnoreCase(user.getStatus())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Tài khoản của bạn đang bị tạm khóa hoặc cấm, không thể gửi báo cáo.");
        }
        return user;
    }

    private ReportResponse mapToResponse(Report report, List<ReportEvidence> evidences, int rewardPoints,
                                         boolean hasAttachedAudio) {
        String reportCode = formatReportCode(report.getId());
        List<ReportEvidenceResponse> evidenceResponses = evidences.stream().map(e ->
                ReportEvidenceResponse.builder()
                        .id(e.getId())
                        .evidenceType(e.getEvidenceType() == null ? null : e.getEvidenceType().name())
                        .fileUrl(e.getFileUrl())
                        .readUrl(supabaseStorageService.createReportEvidenceReadUrl(e.getFileUrl()))
                        .fileHash(e.getFileHash())
                        .createdAt(e.getCreatedAt())
                        .build()
        ).toList();

        return ReportResponse.builder()
                .hasAudioEvidence(hasAttachedAudio)
                .id(report.getId())
                .reportCode(reportCode)
                .targetIdentifier(report.getIndicator() != null ? report.getIndicator().getDisplayValue() : "")
                .threatType(report.getIndicator() != null ? report.getIndicator().getType().name() : "")
                .categoryName(report.getCategory() != null ? report.getCategory().getName() : "")
                .description(report.getDescription())
                .reportedMessage(report.getReportedMessage())
                .regionCode(report.getRegionCode() == null ? null : report.getRegionCode().getCode())
                .status(report.getStatus() == null ? null : report.getStatus().name())
                .rewardPoints(rewardPoints)
                .evidenceCount(evidenceResponses.size() + (hasAttachedAudio ? 1 : 0))
                .evidences(evidenceResponses)
                .createdAt(report.getCreatedAt())
                .build();
    }
    private String normalizeDescription(String value) {
        if (!StringUtils.hasText(value)) {
            return "";
        }
        return value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private List<String> collectFileHashes(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            return List.of();
        }
        List<String> hashes = new ArrayList<>();
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                continue;
            }
            try {
                String hash = supabaseStorageService.calculateHash(file.getBytes());
                if (StringUtils.hasText(hash) && !"HASH_ERROR".equals(hash)) {
                    hashes.add(hash);
                }
            } catch (java.io.IOException e) {
                throw new BadRequestException("Không thể đọc dữ liệu tệp bằng chứng");
            }
        }
        return hashes;
    }

    private String hashClientSignal(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(reportPrivacyProperties.getIpHashSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(("report-ip:" + value.trim()).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Cannot hash client signal", e);
        }
    }}
