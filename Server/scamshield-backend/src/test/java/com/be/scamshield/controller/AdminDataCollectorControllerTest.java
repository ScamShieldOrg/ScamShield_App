package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse.SignalActionItemResult;
import com.be.scamshield.entity.Role;
import com.be.scamshield.entity.User;
import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtTokenProvider;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.ICommunitySignalService;
import com.be.scamshield.service.IDataCollectorService;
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

@WebMvcTest(AdminDataCollectorController.class)
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class AdminDataCollectorControllerTest {

    @Autowired MockMvc mvc;
    @MockitoBean IDataCollectorService dataCollectorService;
    @MockitoBean ICommunitySignalService communitySignalService;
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
    void adminPromotesSignalsSuccessfully() throws Exception {
        AdminCommunitySignalActionResponse response = AdminCommunitySignalActionResponse.builder()
                .totalRequested(1)
                .succeeded(1)
                .skipped(0)
                .failed(0)
                .items(List.of(SignalActionItemResult.builder()
                        .signalId(10L)
                        .normalizedValue("0987654321")
                        .status("SUCCEEDED")
                        .reportId(401L)
                        .message("Đã tạo báo cáo chờ kiểm duyệt #401")
                        .build()))
                .build();
        when(communitySignalService.promoteToModerationQueue(eq(1L), any())).thenReturn(response);

        mvc.perform(post("/api/admin/data-collector/signals/promote")
                        .with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signalIds\":[10]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.succeeded").value(1))
                .andExpect(jsonPath("$.data.items[0].reportId").value(401));

        verify(communitySignalService).promoteToModerationQueue(eq(1L), any());
    }

    @Test
    void adminSyncsSignalsToRagSuccessfully() throws Exception {
        AdminCommunitySignalActionResponse response = AdminCommunitySignalActionResponse.builder()
                .totalRequested(1)
                .succeeded(1)
                .skipped(0)
                .failed(0)
                .items(List.of(SignalActionItemResult.builder()
                        .signalId(10L)
                        .normalizedValue("0987654321")
                        .status("SUCCEEDED")
                        .ragSyncStatus("SYNCED")
                        .message("Đã đồng bộ tri thức vào AI RAG (pgvector)")
                        .build()))
                .build();
        when(communitySignalService.syncToRag(eq(1L), any())).thenReturn(response);

        mvc.perform(post("/api/admin/data-collector/signals/sync-rag")
                        .with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signalIds\":[10]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.items[0].ragSyncStatus").value("SYNCED"));

        verify(communitySignalService).syncToRag(eq(1L), any());
    }

    @Test
    void rejectsNonAdminAndEmptySignalIds() throws Exception {
        mvc.perform(post("/api/admin/data-collector/signals/promote")
                        .with(user("mod").roles("MODERATOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signalIds\":[10]}"))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/admin/data-collector/signals/sync-rag")
                        .with(user(adminPrincipal()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"signalIds\":[]}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(communitySignalService);
    }
}
