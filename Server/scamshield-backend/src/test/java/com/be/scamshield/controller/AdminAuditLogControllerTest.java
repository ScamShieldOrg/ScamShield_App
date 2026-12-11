package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.constant.AuditLogActionGroup;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.admin.AdminAuditLogResponse;
import com.be.scamshield.dto.request.AdminAuditLogFilterRequest;
import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtTokenProvider;
import com.be.scamshield.serviceImpl.AdminAuditLogService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminAuditLogController.class)
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class AdminAuditLogControllerTest {

    private static final String PATH = "/api/admin/audit-logs";
    @Autowired MockMvc mvc;
    @MockitoBean AdminAuditLogService service;
    @MockitoBean JwtTokenProvider tokens;
    @MockitoBean CustomUserDetailsService users;

    @Test
    void adminReceivesPaginatedDataAndAllQueryParametersAreBound() throws Exception {
        var item = new AdminAuditLogResponse(7L, 2L, "Kiểm duyệt viên", "DISPUTE_RETRACT",
                "DISPUTE", 41L, "PENDING", "APPROVED", "OWNERSHIP_VERIFIED", "Bằng chứng xác thực",
                OffsetDateTime.parse("2026-12-02T09:00:00+07:00"), AuditLogActionGroup.APPROVED);
        when(service.list(any())).thenReturn(new PaginatedResponse<>(List.of(item), 1, 11, 2, 10, false, true));

        mvc.perform(get(PATH).with(user("admin").roles("ADMINISTRATOR"))
                        .param("entityType", "DISPUTE").param("entityId", "41")
                        .param("action", "DISPUTE_RETRACT").param("reasonCode", "OWNERSHIP_VERIFIED")
                        .param("actionGroup", "APPROVED")
                        .param("keyword", "xác thực").param("page", "1").param("size", "10"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.currentPage").value(1))
                .andExpect(jsonPath("$.data.data[0].reasonCode").value("OWNERSHIP_VERIFIED"))
                .andExpect(jsonPath("$.data.data[0].actionGroup").value("APPROVED"))
                .andExpect(jsonPath("$.data.data[0].ipHash").doesNotExist());

        var filter = ArgumentCaptor.forClass(AdminAuditLogFilterRequest.class);
        verify(service).list(filter.capture());
        var value = filter.getValue();
        assertThat(value.getEntityType()).isEqualTo("DISPUTE");
        assertThat(value.getEntityId()).isEqualTo(41L);
        assertThat(value.getAction()).isEqualTo("DISPUTE_RETRACT");
        assertThat(value.getActionGroup()).isEqualTo(AuditLogActionGroup.APPROVED);
        assertThat(value.getReasonCode()).isEqualTo("OWNERSHIP_VERIFIED");
        assertThat(value.getKeyword()).isEqualTo("xác thực");
        assertThat(value.getPage()).isEqualTo(1);
        assertThat(value.getSize()).isEqualTo(10);
    }

    @Test
    void rejectsUnauthenticatedAndNonAdminReadsAndAdminDeletes() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(get(PATH).with(user("mod").roles("MODERATOR"))).andExpect(status().isForbidden());
        mvc.perform(delete(PATH).with(user("admin").roles("ADMINISTRATOR"))).andExpect(status().isMethodNotAllowed());
        verifyNoInteractions(service);
    }

    @Test
    void rejectsInvalidFiltersBeforeQuerying() throws Exception {
        mvc.perform(get(PATH).with(user("admin").roles("ADMINISTRATOR")).param("size", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(PATH).with(user("admin").roles("ADMINISTRATOR")).param("entityId", "0"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(PATH).with(user("admin").roles("ADMINISTRATOR"))
                        .param("startDate", "2026-12-03").param("endDate", "2026-12-02"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
}
