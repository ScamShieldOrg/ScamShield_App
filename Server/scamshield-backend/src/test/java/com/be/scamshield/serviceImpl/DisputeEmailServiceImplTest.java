package com.be.scamshield.serviceImpl;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;

import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DisputeEmailServiceImplTest {

    @Mock
    private ObjectProvider<JavaMailSender> mailSenderProvider;

    @Mock
    private JavaMailSender mailSender;

    @Test
    void sendDisputeResolution_Retract_SendsFormattedEmail() throws Exception {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSenderProvider.getIfAvailable()).thenReturn(mailSender);
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        DisputeEmailServiceImpl service = new DisputeEmailServiceImpl(
                mailSenderProvider,
                "noreply@scamshield.vn",
                "Hệ thống ScamShield",
                Runnable::run
        );

        service.sendDisputeResolution(
                41L,
                "owner@example.com",
                "Nguyễn Văn A",
                "0912 443 882",
                true,
                "Đã xác minh chính chủ qua hợp đồng thuê bao và gỡ bỏ khỏi blacklist."
        );

        verify(mailSender).send(mimeMessage);
        assertThat(mimeMessage.getSubject()).contains("#DSP-41").contains("chấp thuận");
        assertThat(mimeMessage.getAllRecipients()[0].toString()).isEqualTo("owner@example.com");
    }

    @Test
    void sendDisputeResolution_SkipsInvalidRecipientOrPlaceholderFromEmail() {
        DisputeEmailServiceImpl placeholderService = new DisputeEmailServiceImpl(
                mailSenderProvider,
                "your-email@gmail.com",
                "ScamShield",
                Runnable::run
        );
        when(mailSenderProvider.getIfAvailable()).thenReturn(mailSender);

        placeholderService.sendDisputeResolution(41L, "owner@example.com", "A", "0912443882", true, "Lý do hợp lệ đủ 20 ký tự...");
        placeholderService.sendDisputeResolution(41L, "0912443882", "A", "0912443882", true, "Lý do hợp lệ đủ 20 ký tự...");

        verify(mailSender, never()).send(org.mockito.ArgumentMatchers.any(MimeMessage.class));
    }
}
