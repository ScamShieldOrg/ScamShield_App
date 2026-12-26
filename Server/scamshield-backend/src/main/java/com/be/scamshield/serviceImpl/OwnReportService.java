package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.ReportEvidenceType;
import static com.be.scamshield.util.ReportEvidenceTypeResolver.resolveEvidenceType;
import com.be.scamshield.constant.VietnamProvince;
import com.be.scamshield.dto.request.UpdateOwnReportRequest;
import com.be.scamshield.dto.response.ReportDetailTrackingResponse;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.ReportEvidence;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.repository.*;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IUserReportTrackingService;
import com.be.scamshield.service.IOwnReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class OwnReportService implements IOwnReportService {
    private final ReportRepository reports;
    private final IndicatorRepository indicators;
    private final ReportEvidenceRepository evidences;
    private final ModerationActionRepository moderation;
    private final ScamCategorieRepository categories;
    private final AuditLogRepository audits;
    private final IUserReportTrackingService tracking;
    private final Clock applicationClock;
    private final EvidenceAnalysisQueueService evidenceAnalysis;

    private Report editable(Long id, UserPrincipal principal) {
        if (principal == null || principal.getId() == null) throw new UnauthorizedException("Vui lòng đăng nhập");
        if (id == null || id <= 0) throw new BadRequestException("ID báo cáo phải là số dương");
        // Serialize edits/withdrawals with moderator decisions for the same indicator.
        indicators.lockForReport(id);
        Report report = reports.findByIdAndReporterUserId(id, principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy báo cáo của bạn"));
        if (report.getStatus() != ReportStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Chỉ được sửa hoặc thu hồi báo cáo chưa bắt đầu kiểm duyệt");
        }
        return report;
    }

    @Transactional
    public ReportDetailTrackingResponse update(Long id, UpdateOwnReportRequest request, UserPrincipal principal) {
        Report report = editable(id, principal);
        var audioEvidence = evidences.findAudio(report.getId()).orElse(null);
        boolean audioRemovalPending = audioEvidence != null
                && (request.getDetachAudioRecording() == null
                    ? audioEvidence.isAudioRemovalPending() : request.getDetachAudioRecording());
        if (request.getDescription() == null || request.getDescription().isBlank()) throw new BadRequestException("Mô tả không được để trống");
        report.setDescription(request.getDescription().strip());
        String message = request.getReportedMessage();
        if (message != null) {
            report.setReportedMessage(message.isBlank() ? null : message);
        }
        if (request.getRegionCode() != null) {
            String region = request.getRegionCode().strip();
            if (VietnamProvince.fromCode(region).isEmpty()) throw new BadRequestException("Vui lòng chọn tỉnh/thành hợp lệ trong danh sách");
            report.setRegionCode(VietnamProvince.fromCode(region).orElseThrow());
        }
        if (request.getCategoryId() != null) {
            report.setCategory(categories.findById(request.getCategoryId())
                    .orElseThrow(() -> new BadRequestException("Danh mục không tồn tại")));
        }
        LocalDateTime now = LocalDateTime.now(applicationClock);
        boolean hasImage = false;
        if (request.getEvidences() != null) {
            var previous = evidences.findByReportId(id);
            var byId = new HashMap<Long, ReportEvidence>();
            previous.forEach(item -> byId.put(item.getId(), item));
            var usedIds = new HashSet<Long>();
            var retainedIds = new HashSet<Long>();
            for (var item : request.getEvidences()) {
                if (item.isRestoreOriginal()) {
                    ReportEvidence originalTarget = byId.get(item.getEvidenceId());
                    if (originalTarget == null || !usedIds.add(originalTarget.getId())) {
                        throw new BadRequestException("Minh chứng không thuộc báo cáo hoặc bị chọn trùng");
                    }
                    applyOriginalImage(originalTarget);
                    hasImage |= isImage(originalTarget.getEvidenceType());
                    retainedIds.add(originalTarget.getId());
                    continue;
                }
                ReportEvidenceType type = resolveEvidenceType(item.getEvidenceType(), item.getFileName(), item.getFileUrl());
                hasImage |= isImage(type);
                ReportEvidence prior = null;
                if (item.getEvidenceId() != null) {
                    prior = byId.get(item.getEvidenceId());
                    if (prior == null || !usedIds.add(item.getEvidenceId())) {
                        throw new BadRequestException("Minh chứng không thuộc báo cáo hoặc bị chọn trùng");
                    }
                    if (Objects.equals(prior.getFileUrl(), item.getFileUrl())
                            && Objects.equals(prior.getFileName(), item.getFileName())
                            && Objects.equals(prior.getFileHash(), item.getFileHash())
                            && prior.getEvidenceType() == type) {
                        retainedIds.add(prior.getId());
                        continue;
                    }
                }
                ReportEvidence replacement = ReportEvidence.builder().report(report).fileUrl(item.getFileUrl())
                        .fileName(item.getFileName()).fileHash(item.getFileHash())
                        .evidenceType(type).createdAt(now).build();
                if (prior != null && prior.getEvidenceType() != ReportEvidenceType.PDF
                        && replacement.getEvidenceType() != ReportEvidenceType.PDF) {
                    var original = prior.getOriginalImage();
                    if (original == null && !Objects.equals(prior.getFileUrl(), item.getFileUrl())) {
                        original = new ReportEvidence.OriginalImage(
                                prior.getFileUrl(), prior.getFileName(), prior.getFileHash(), prior.getEvidenceType());
                    }
                    replacement.setOriginalImage(original);
                }
                if (prior != null && Objects.equals(prior.getFileUrl(), replacement.getFileUrl())) {
                    evidenceAnalysis.prepareFromUrl(replacement);
                } else {
                    evidenceAnalysis.prepareReporterUpload(replacement, principal.getId());
                }
                evidences.save(replacement);
            }
            evidences.deleteAll(previous.stream().filter(item -> !retainedIds.contains(item.getId())).toList());
        } else if (audioRemovalPending) {
            hasImage = evidences.findByReportId(id).stream().anyMatch(item -> isImage(item.getEvidenceType()));
        }
        if (audioRemovalPending && !hasImage) {
            throw new BadRequestException("Vui lòng tải lên ít nhất một ảnh JPG hoặc PNG để lưu báo cáo khi bỏ đính kèm bản ghi âm.");
        }
        if (audioEvidence != null) {
            audioEvidence.setAudioRemovalPending(audioRemovalPending);
        }
        report.setUpdatedAt(now);
        reports.save(report);
        audit(report, "UPDATE_OWN_REPORT", "PENDING", now);
        return tracking.getReportDetail(principal.getId(), id);
    }

    private boolean isImage(ReportEvidenceType type) {
        return type == ReportEvidenceType.JPG || type == ReportEvidenceType.PNG;
    }

    @Transactional
    public ReportDetailTrackingResponse restoreOriginalEvidence(Long id, Long evidenceId, UserPrincipal principal) {
        Report report = editable(id, principal);
        ReportEvidence evidence = evidences.findByIdForAnalysis(evidenceId)
                .filter(item -> id.equals(item.getReport().getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy minh chứng trong báo cáo"));
        applyOriginalImage(evidence);
        LocalDateTime now = LocalDateTime.now(applicationClock);
        report.setUpdatedAt(now);
        reports.save(report);
        audit(report, "UPDATE_OWN_REPORT", "PENDING", now);
        return tracking.getReportDetail(principal.getId(), id);
    }

    private void applyOriginalImage(ReportEvidence evidence) {
        var original = evidence.getOriginalImage();
        if (original == null) throw new BadRequestException("Minh chứng này chưa có bản gốc để khôi phục");

        evidence.setFileUrl(original.fileUrl());
        evidence.setFileName(original.fileName());
        evidence.setFileHash(original.fileHash());
        evidence.setEvidenceType(original.evidenceType());
        evidence.setOriginalImage(null);
        evidence.setPerceptualHash(null);
        evidence.setOcrText(null);
        evidence.setOcrTextHash(null);
        evidence.setOcrSimHash(null);
        evidence.setAnalysisVersion(null);
        evidence.setAnalyzedAt(null);
        evidenceAnalysis.prepareFromUrl(evidence);
        evidences.save(evidence);
    }

    @Transactional
    public void withdraw(Long id, UserPrincipal principal) {
        Report report = editable(id, principal);
        report.setStatus(ReportStatus.WITHDRAWN);
        LocalDateTime now = LocalDateTime.now(applicationClock);
        report.setUpdatedAt(now);
        reports.save(report);
        audit(report, "WITHDRAW_OWN_REPORT", "WITHDRAWN", now);
    }

    private void audit(Report report, String action, String newStatus, LocalDateTime now) {
        audits.append(AuditLog.builder().actorUser(report.getReporterUser()).entityType("REPORT").entityId(report.getId())
                .action(action).previousValue("PENDING").newValue(newStatus)
                .reason("Người gửi tự cập nhật hoặc thu hồi báo cáo trước kiểm duyệt").createdAt(now).build());
    }
}
