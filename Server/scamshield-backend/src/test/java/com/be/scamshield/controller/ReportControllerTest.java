package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.dto.request.CreateReportRequest;
import com.be.scamshield.dto.request.PresignedUrlRequest;
import com.be.scamshield.dto.response.PresignedUrlResponse;
import com.be.scamshield.dto.response.ReportResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtTokenProvider;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IReportService;
import com.be.scamshield.service.IReportAudioEvidenceService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ReportController.class)
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class ReportControllerTest {
    @MockitoBean private IReportService reports;
    @MockitoBean private IReportAudioEvidenceService audioEvidence;
    @MockitoBean private JwtTokenProvider tokenProvider;
    @MockitoBean private CustomUserDetailsService userDetails;
    @Autowired private MockMvc mvc;

    private static final String REQUEST = """
            {"threatType":"PHONE","targetIdentifier":"0912345678","category":"OTHER",
             "description":"Nội dung báo cáo","regionCode":"01","isConfirmed":true}
            """;

    @Test
    void authenticatedReporterCanRequestAnEvidenceUploadUrl() throws Exception {
        var caller = UserPrincipal.builder().id(1L).username("reporter@example.test")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_REGISTERED_USER"))).build();
        var request = new PresignedUrlRequest("proof.jpg", "image/jpeg");
        when(reports.createEvidenceUploadUrl(request, caller)).thenReturn(PresignedUrlResponse.builder()
                .uploadUrl("https://storage.example.test/upload").fileUrl("https://storage.example.test/proof.jpg").build());

        mvc.perform(post("/api/reports/presigned-url").with(user(caller))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fileName":"proof.jpg","contentType":"image/jpeg"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.uploadUrl").value("https://storage.example.test/upload"))
                .andExpect(jsonPath("$.data.fileUrl").value("https://storage.example.test/proof.jpg"));
    }

    @Test
    void moderatorCannotSubmitReportsOrRequestEvidenceUpload() throws Exception {
        var moderator = user("moderator").roles("MODERATOR");
        mvc.perform(post("/api/reports/presigned-url").with(moderator)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fileName":"proof.jpg","contentType":"image/jpeg"}
                                """))
                .andExpect(status().isForbidden());
        mvc.perform(multipart("/api/reports")
                        .file(new MockMultipartFile("request", "request.json", "application/json", REQUEST.getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("files", "proof.png", "image/png", new byte[]{1}))
                        .with(moderator))
                .andExpect(status().isForbidden());
        verifyNoInteractions(reports);
    }

    @Test
    void anonymousCannotReadReportDetail() throws Exception {
        mvc.perform(get("/api/reports/42")).andExpect(status().isUnauthorized());
        verifyNoInteractions(reports);
    }

    @Test
    void detailForwardsAuthenticatedCallerAndReturnsOnlyScopedResult() throws Exception {
        UserPrincipal caller = UserPrincipal.builder().id(1L).username("reporter@example.test")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_REGISTERED_USER"))).build();
        when(reports.getReportById(42L, caller)).thenReturn(ReportResponse.builder().id(42L).build());
        mvc.perform(get("/api/reports/42").with(user(caller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(42));
        verify(reports).getReportById(42L, caller);
    }

    @Test
    void foreignReportReturns404WithoutEvidence() throws Exception {
        UserPrincipal other = UserPrincipal.builder().id(2L).username("other@example.test")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_REGISTERED_USER"))).build();
        when(reports.getReportById(42L, other)).thenThrow(new ResourceNotFoundException("Không tìm thấy báo cáo"));
        mvc.perform(get("/api/reports/42").with(user(other)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.data.evidences").doesNotExist());
        verify(reports).getReportById(42L, other);
    }

    @Test
    void multipartSelfReportReturnsVietnameseBadRequest() throws Exception {
        when(reports.createReport(any(CreateReportRequest.class), anyList(), any(UserPrincipal.class)))
                .thenThrow(new BadRequestException("Không thể tự báo cáo chính mình."));
        mvc.perform(multipart("/api/reports")
                        .file(new MockMultipartFile("request", "request.json", "application/json", REQUEST.getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("files", "proof.png", "image/png", new byte[]{1, 2, 3}))
                        .with(user(principal())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.isSuccess").value(false))
                .andExpect(jsonPath("$.message").value("Không thể tự báo cáo chính mình."));
    }

    @Test
    void missingFilesAreRejectedBeforeCallingService() throws Exception {
        mvc.perform(multipart("/api/reports")
                        .file(new MockMultipartFile("request", "request.json", "application/json", REQUEST.getBytes(StandardCharsets.UTF_8)))
                        .with(user(principal())))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(reports);
    }

    @Test
    void acceptsAudioReferenceWithoutAFilePart() throws Exception {
        var id = java.util.UUID.randomUUID();
        String request = REQUEST.strip().replaceFirst("\\}\\s*$", ", \"audioRecordingId\":\"" + id + "\"}");
        when(reports.createReport(any(CreateReportRequest.class), org.mockito.ArgumentMatchers.isNull(), any(UserPrincipal.class)))
                .thenReturn(ReportResponse.builder().id(42L).build());
        mvc.perform(multipart("/api/reports")
                        .file(new MockMultipartFile("request", "request.json", "application/json", request.getBytes(StandardCharsets.UTF_8)))
                        .with(user(principal())))
                .andExpect(status().isCreated());
        var captured = ArgumentCaptor.forClass(CreateReportRequest.class);
        verify(reports).createReport(captured.capture(), org.mockito.ArgumentMatchers.isNull(), any(UserPrincipal.class));
        org.junit.jupiter.api.Assertions.assertEquals(id, captured.getValue().getAudioRecordingId());
    }

    @Test
    void acceptsOmittedOrMultilineMessageWithMultipartFiles() throws Exception {
        when(reports.createReport(any(CreateReportRequest.class), anyList(), any(UserPrincipal.class)))
                .thenReturn(ReportResponse.builder().id(42L).regionCode("01").build());
        String message = "Tin nhắn gốc\n" + "Chuyển tiền ngay. ".repeat(30);
        String withMessage = REQUEST.replace("\"description\"", "\"reportedMessage\":\""
                + message.replace("\n", "\\n") + "\",\"description\"");
        for (String body : List.of(REQUEST, withMessage)) {
            mvc.perform(multipart("/api/reports")
                            .file(new MockMultipartFile("request", "request.json", "application/json", body.getBytes(StandardCharsets.UTF_8)))
                            .file(new MockMultipartFile("files", "proof.png", "image/png", new byte[]{1}))
                            .with(user(principal())))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.regionCode").value("01"));
        }
        ArgumentCaptor<CreateReportRequest> captured = ArgumentCaptor.forClass(CreateReportRequest.class);
        verify(reports, times(2)).createReport(captured.capture(), anyList(), any(UserPrincipal.class));
        assertNull(captured.getAllValues().get(0).getReportedMessage());
        assertEquals(message, captured.getAllValues().get(1).getReportedMessage());
        assertEquals("01", captured.getValue().getRegionCode());
    }

    @Test
    void rejectsMessageOverLimitBeforeCreatingReport() throws Exception {
        String body = REQUEST.replace("\"description\"", "\"reportedMessage\":\""
                + "a".repeat(10001) + "\",\"description\"");
        mvc.perform(multipart("/api/reports")
                        .file(new MockMultipartFile("request", "request.json", "application/json", body.getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("files", "proof.png", "image/png", new byte[]{1}))
                        .with(user(principal())))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(reports);
    }

    private UserPrincipal principal() {
        return UserPrincipal.builder().id(1L).username("reporter@example.com")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_REGISTERED_USER"))).build();
    }

    @Test
    void audioRoutesKeepTheirUrlsPermissionsAndCachePolicy() throws Exception {
        var owner = UserPrincipal.builder().id(1L).username("owner")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_REGISTERED_USER"))).build();
        var moderator = UserPrincipal.builder().id(2L).username("moderator")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_MODERATOR"))).build();

        mvc.perform(get("/api/user/reports/14/audio-evidence").with(user(owner)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
        mvc.perform(get("/api/moderator/reports/14/audio-evidence").with(user(owner)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/moderator/reports/14/audio-evidence").param("playback", "true").with(user(moderator)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));

        verify(audioEvidence).forOwner(14L, owner, false);
        verify(audioEvidence).forModerator(14L, moderator, true);
    }
}
