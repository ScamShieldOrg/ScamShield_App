package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ImportItemResult;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ItemOutcome;
import com.be.scamshield.dto.request.AdminCommunityImportRequest.ImportMode;
import com.be.scamshield.entity.Role;
import com.be.scamshield.entity.User;
import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtTokenProvider;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAdminCommunityImportService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminCommunityImportController.class)
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class AdminCommunityImportControllerTest {

    private static final String PATH = "/api/admin/community-imports";

    @Autowired MockMvc mvc;
    @MockitoBean IAdminCommunityImportService service;
    @MockitoBean JwtTokenProvider tokens;
    @MockitoBean CustomUserDetailsService users;

    private UserPrincipal adminPrincipal() {
        return UserPrincipal.create(User.builder()
                .id(1L)
                .fullName("Admin")
                .email("admin@scamshield.vn")
                .role(Role.builder().name("ADMINISTRATOR").build())
                .build());
    }

    @Test
    void adminImportsCommunityBatchSuccessfully() throws Exception {
        AdminCommunityImportResponse response = AdminCommunityImportResponse.builder()
                .mode(ImportMode.STAGING_QUEUE)
                .totalReceived(1)
                .queuedForReview(1)
                .items(List.of(ImportItemResult.builder()
                        .indicatorType("PHONE")
                        .normalizedValue("0987654321")
                        .outcome(ItemOutcome.QUEUED_PENDING)
                        .indicatorId(100L)
                        .reportId(501L)
                        .message("Đã đưa vào hàng chờ kiểm duyệt (PENDING)")
                        .build()))
                .build();
        when(service.importBatch(eq(1L), any())).thenReturn(response);

        String body = """
                {
                  "mode": "STAGING_QUEUE",
                  "records": [
                    {
                      "indicatorType": "PHONE",
                      "normalizedPhone": "0987654321",
                      "phoneRole": "SCAMMER_CANDIDATE",
                      "primaryCategory": "GIA_DANH_NGAN_HANG",
                      "riskScore": 75,
                      "verdict": "SCAM"
                    }
                  ]
                }
                """;

        mvc.perform(post(PATH)
                        .with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.queuedForReview").value(1))
                .andExpect(jsonPath("$.data.items[0].outcome").value("QUEUED_PENDING"))
                .andExpect(jsonPath("$.data.items[0].reportId").value(501));

        verify(service).importBatch(eq(1L), any());
    }

    @Test
    void rejectsUnauthenticatedAndNonAdminCallers() throws Exception {
        String body = "{\"records\":[{\"normalizedPhone\":\"0987654321\"}]}";
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(PATH).with(user("mod").roles("MODERATOR"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void rejectsEmptyRecordsAndBlankPhoneValidation() throws Exception {
        mvc.perform(post(PATH).with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"records\":[]}"))
                .andExpect(status().isBadRequest());

        mvc.perform(post(PATH).with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"records\":[{\"normalizedPhone\":\"   \"}]}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }
}
