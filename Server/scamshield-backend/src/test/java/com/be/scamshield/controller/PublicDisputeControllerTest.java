package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.DisputeIndicatorType;
import com.be.scamshield.constant.DisputeLegalRelationship;
import com.be.scamshield.constant.DisputeStatus;
import com.be.scamshield.dto.request.SubmitPublicDisputeRequest;
import com.be.scamshield.dto.response.PublicDisputeSubmissionResponse;
import com.be.scamshield.dto.response.PublicDisputeTrackingResponse;
import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtTokenProvider;
import com.be.scamshield.service.IDisputeSubmissionService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PublicDisputeController.class)
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class PublicDisputeControllerTest {

    @MockitoBean
    private IDisputeSubmissionService submissionService;

    @MockitoBean
    private JwtTokenProvider tokenProvider;

    @MockitoBean
    private CustomUserDetailsService customUserDetailsService;

    @Autowired
    private MockMvc mvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("Anonymous asset owner can submit public dispute without authentication")
    void submitPublic_Anonymous_Created() throws Exception {
        SubmitPublicDisputeRequest payload = new SubmitPublicDisputeRequest();
        payload.setSubmitterName("Công ty TNHH ABC");
        payload.setSubmitterContact("legal@abc.vn");
        payload.setIndicatorType(DisputeIndicatorType.URL);
        payload.setIndicatorValue("tiki-viec-lam-tai-nha.online");
        payload.setLegalRelationship(DisputeLegalRelationship.OWNER);
        payload.setReason("Tên miền thuộc quyền sở hữu hợp pháp của chúng tôi và bị báo cáo nhầm.");
        payload.setAgreeTerms(true);

        PublicDisputeSubmissionResponse response = new PublicDisputeSubmissionResponse(
                99L,
                "DSP-99",
                "AABBCCDD1122334455667788",
                DisputeStatus.PENDING,
                DisputeIndicatorType.URL,
                "tiki-viec-lam-tai-nha.online",
                "Công ty TNHH ABC",
                "l***@abc.vn",
                DisputeLegalRelationship.OWNER,
                payload.getReason(),
                LocalDateTime.of(2026, 12, 2, 16, 45),
                LocalDateTime.of(2026, 12, 2, 16, 45),
                1,
                List.of()
        );
        when(submissionService.submitPublic(any(SubmitPublicDisputeRequest.class), any(), any()))
                .thenReturn(response);

        MockMultipartFile requestPart = new MockMultipartFile(
                "request",
                "",
                MediaType.APPLICATION_JSON_VALUE,
                objectMapper.writeValueAsString(payload).getBytes(StandardCharsets.UTF_8)
        );
        MockMultipartFile pdfPart = new MockMultipartFile(
                "files",
                "domain-cert.pdf",
                MediaType.APPLICATION_PDF_VALUE,
                "%PDF-1.4 dummy".getBytes(StandardCharsets.US_ASCII)
        );

        mvc.perform(multipart("/api/public/disputes").file(requestPart).file(pdfPart))
                .andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.disputeCode").value("DSP-99"))
                .andExpect(jsonPath("$.data.trackingToken").value("AABBCCDD1122334455667788"))
                .andExpect(jsonPath("$.data.submitterContactMasked").value("l***@abc.vn"));
    }

    @Test
    @DisplayName("Anonymous user can track public dispute status with code and tracking token")
    void trackPublicDispute_Anonymous_Success() throws Exception {
        PublicDisputeTrackingResponse tracking = new PublicDisputeTrackingResponse(
                99L,
                "DSP-99",
                DisputeStatus.APPROVED,
                DisputeIndicatorType.URL,
                "tiki-viec-lam-tai-nha.online",
                ConfirmedIndicatorStatus.RETRACTED,
                LocalDateTime.of(2026, 12, 2, 17, 0),
                "Đã tiếp nhận hồ sơ khiếu nại công khai, chờ thẩm định.",
                "RETRACT",
                "Chứng nhận sở hữu tên miền hợp lệ, chấp thuận gỡ khỏi blacklist.",
                LocalDateTime.of(2026, 12, 2, 16, 45),
                LocalDateTime.of(2026, 12, 2, 17, 0),
                LocalDateTime.of(2026, 12, 2, 17, 0),
                1
        );
        when(submissionService.trackPublicDispute(eq("DSP-99"), eq("AABBCCDD1122334455667788")))
                .thenReturn(tracking);

        mvc.perform(get("/api/public/disputes/track")
                        .param("code", "DSP-99")
                        .param("token", "AABBCCDD1122334455667788"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.blacklistStatus").value("RETRACTED"));
    }

    @Test
    @DisplayName("Public dispute rejects invalid email or short reason with 400 Bad Request")
    void submitPublic_InvalidRequest_BadRequest() throws Exception {
        SubmitPublicDisputeRequest invalid = new SubmitPublicDisputeRequest();
        invalid.setSubmitterName("A");
        invalid.setSubmitterContact("not-an-email");
        invalid.setIndicatorType(DisputeIndicatorType.PHONE);
        invalid.setIndicatorValue("0912443882");
        invalid.setLegalRelationship(DisputeLegalRelationship.OWNER);
        invalid.setReason("Quá ngắn");
        invalid.setAgreeTerms(true);

        MockMultipartFile requestPart = new MockMultipartFile(
                "request",
                "",
                MediaType.APPLICATION_JSON_VALUE,
                objectMapper.writeValueAsString(invalid).getBytes(StandardCharsets.UTF_8)
        );

        mvc.perform(multipart("/api/public/disputes").file(requestPart))
                .andExpect(status().isBadRequest());
    }
}
