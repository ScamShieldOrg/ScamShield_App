package com.be.scamshield.serviceImpl;

import com.be.scamshield.service.IDisputeEmailService;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.util.HtmlUtils;

import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Service
@Slf4j
public class DisputeEmailServiceImpl implements IDisputeEmailService {

    private static final String PLACEHOLDER_EMAIL = "your-email@gmail.com";

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String fromEmail;
    private final String mailDisplayName;
    private final Executor deliveryExecutor;
    private final ExecutorService ownedExecutor;

    @Autowired
    public DisputeEmailServiceImpl(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.mail.from-email:}") String fromEmail,
            @Value("${spring.mail.display-name:ScamShield}") String mailDisplayName) {
        ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "dispute-email-delivery");
            thread.setDaemon(true);
            return thread;
        });
        this.mailSenderProvider = mailSenderProvider;
        this.fromEmail = fromEmail;
        this.mailDisplayName = mailDisplayName;
        this.deliveryExecutor = executor;
        this.ownedExecutor = executor;
    }

    DisputeEmailServiceImpl(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            String fromEmail,
            String mailDisplayName,
            Executor deliveryExecutor) {
        this.mailSenderProvider = mailSenderProvider;
        this.fromEmail = fromEmail;
        this.mailDisplayName = mailDisplayName;
        this.deliveryExecutor = deliveryExecutor;
        this.ownedExecutor = null;
    }

    @PreDestroy
    void shutdown() {
        if (ownedExecutor != null) {
            ownedExecutor.shutdown();
        }
    }

    @Override
    public void sendDisputeResolution(
            Long disputeId,
            String recipientEmail,
            String recipientName,
            String indicatorDisplay,
            boolean retracted,
            String resolutionReason) {
        if (!isDeliverableEmail(recipientEmail)) {
            log.debug("Bỏ qua gửi email kết quả khiếu nại {}: không có địa chỉ email hợp lệ", disputeId);
            return;
        }
        JavaMailSender mailSender = mailSenderProvider != null ? mailSenderProvider.getIfAvailable() : null;
        if (mailSender == null || !StringUtils.hasText(fromEmail)
                || PLACEHOLDER_EMAIL.equalsIgnoreCase(fromEmail.trim())) {
            log.debug("Bỏ qua gửi email kết quả khiếu nại {}: dịch vụ email chưa được cấu hình", disputeId);
            return;
        }

        String safeName = StringUtils.hasText(recipientName) ? recipientName.trim() : "Quý khách";
        String safeIndicator = StringUtils.hasText(indicatorDisplay) ? indicatorDisplay.trim() : ("#DSP-" + disputeId);
        String safeReason = StringUtils.hasText(resolutionReason) ? resolutionReason.trim() : "";

        deliveryExecutor.execute(() -> deliver(mailSender, disputeId, recipientEmail.trim(), safeName, safeIndicator,
                retracted, safeReason));
    }

    private void deliver(
            JavaMailSender mailSender,
            Long disputeId,
            String recipientEmail,
            String recipientName,
            String indicatorDisplay,
            boolean retracted,
            String resolutionReason) {
        try {
            var message = mailSender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromEmail, StringUtils.hasText(mailDisplayName) ? mailDisplayName : "ScamShield");
            helper.setTo(recipientEmail);

            String subject = retracted
                    ? "[ScamShield] Khiếu nại #DSP-" + disputeId + " đã được chấp thuận - Đã gỡ khỏi Blacklist"
                    : "[ScamShield] Thông báo kết quả thẩm định khiếu nại #DSP-" + disputeId;
            String outcomeLabel = retracted
                    ? "CHẤP THUẬN (ĐÃ GỠ KHỎI BLACKLIST)"
                    : "TỪ CHỐI (GIỮ NGUYÊN CẢNH BÁO)";
            String outcomeDescription = retracted
                    ? "Chỉ số " + indicatorDisplay
                            + " đã được gỡ bỏ khỏi danh sách cảnh báo công khai (Active Blacklist) của ScamShield."
                    : "Cảnh báo hiện hành đối với chỉ số " + indicatorDisplay
                            + " vẫn được giữ nguyên trên hệ thống ScamShield.";

            String plain = "Kính gửi " + recipientName + ",\n\n"
                    + "Hồ sơ khiếu nại #DSP-" + disputeId + " của bạn đã hoàn tất quá trình thẩm định.\n"
                    + "Kết quả: " + outcomeLabel + "\n"
                    + outcomeDescription + "\n"
                    + "Lý do thẩm định: " + resolutionReason + "\n\n"
                    + "Trân trọng,\nĐội ngũ ScamShield";

            String escapedName = HtmlUtils.htmlEscape(recipientName);
            String escapedIndicator = HtmlUtils.htmlEscape(indicatorDisplay);
            String escapedReason = HtmlUtils.htmlEscape(resolutionReason)
                    .replace("\r\n", "\n")
                    .replace("\r", "\n")
                    .replace("\n", "<br>");
            String badgeColor = retracted ? "#15803d" : "#b91c1c";

            String html = "<div style=\"font-family:Arial,sans-serif;line-height:1.6;color:#1e293b;max-width:600px;margin:0 auto;\">"
                    + "<h2 style=\"color:#0f172a;\">Thông báo kết quả thẩm định khiếu nại</h2>"
                    + "<p>Kính gửi <strong>" + escapedName + "</strong>,</p>"
                    + "<p>Hồ sơ khiếu nại <strong>#DSP-" + disputeId + "</strong> đối với chỉ số <strong>"
                    + escapedIndicator + "</strong> đã hoàn tất quá trình thẩm định.</p>"
                    + "<p><strong>Kết quả:</strong> <span style=\"color:" + badgeColor + ";font-weight:bold;\">"
                    + outcomeLabel + "</span></p>"
                    + "<p>" + HtmlUtils.htmlEscape(outcomeDescription) + "</p>"
                    + "<div style=\"background:#f8fafc;border-left:4px solid " + badgeColor
                    + ";padding:12px 16px;margin:16px 0;\">"
                    + "<strong>Lý do thẩm định:</strong><br/>" + escapedReason
                    + "</div>"
                    + "<p style=\"color:#64748b;font-size:13px;\">Trân trọng,<br/>Đội ngũ ScamShield</p>"
                    + "</div>";

            helper.setSubject(subject);
            helper.setText(plain, html);
            mailSender.send(message);
            log.info("Đã gửi email thông báo kết quả khiếu nại #DSP-{} thành công", disputeId);
        } catch (Exception ex) {
            log.warn("Không thể gửi email kết quả khiếu nại #DSP-{}: {}", disputeId, ex.getMessage());
        }
    }

    private boolean isDeliverableEmail(String contact) {
        if (!StringUtils.hasText(contact)) {
            return false;
        }
        String trimmed = contact.trim();
        int at = trimmed.indexOf('@');
        return at > 0 && at < trimmed.length() - 1 && !trimmed.contains(" ");
    }
}
