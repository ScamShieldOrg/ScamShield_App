package com.be.scamshield.controller;

import com.be.scamshield.config.SecurityConfig;
import com.be.scamshield.dto.partner.PartnerIncidentSummary;
import com.be.scamshield.dto.partner.PartnerSuggestionResponse;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.security.*;
import com.be.scamshield.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import java.util.List;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest({PartnerIncidentController.class, ConfirmedIndicatorController.class})
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class PartnerIncidentControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean IPartnerIncidentService incidents;
    @MockitoBean IConfirmedIndicatorService confirmed;
    @MockitoBean JwtTokenProvider tokens;
    @MockitoBean CustomUserDetailsService users;

    @Test void approvedIncidentHasNoUpdateEndpoint() throws Exception {
        mvc.perform(patch("/api/moderator/confirmed-indicators/5")
                .with(user(principal("MODERATOR")))
                .contentType("application/json").content("{\"impersonatedPartnerId\":99}"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.isSuccess").value(false));
        verifyNoInteractions(confirmed);
    }

    @Test void partnerEndpointsRequireAuthenticationAndPartnerRole() throws Exception {
        mvc.perform(get("/api/partner/incidents")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/partner/incidents").with(user(principal("MODERATOR")))).andExpect(status().isForbidden());
        mvc.perform(get("/api/partner/incidents").with(user(principal("ADMINISTRATOR")))).andExpect(status().isForbidden());
        verifyNoInteractions(incidents);
    }

    @Test void summaryUsesPrincipalAndNeverCachesPrivateData() throws Exception {
        when(incidents.summary(eq(10L), any())).thenReturn(new PartnerIncidentSummary(3, 1, 4));
        mvc.perform(get("/api/partner/incidents/summary").with(user(principal("BUSINESS_PARTNER"))).param("partnerId", "99"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.active").value(3));
        verify(incidents).summary(eq(10L), any());
    }

    @Test void outOfScopeCaseReturns404WithoutDetails() throws Exception {
        when(incidents.detail(10L, 5L)).thenThrow(new ResourceNotFoundException("Không tìm thấy vụ việc"));
        mvc.perform(get("/api/partner/incidents/5").with(user(principal("BUSINESS_PARTNER"))))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.isSuccess").value(false));
    }

    @Test void invalidListParametersAreRejected() throws Exception {
        mvc.perform(get("/api/partner/incidents").with(user(principal("BUSINESS_PARTNER"))).param("status", "PENDING"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/partner/incidents").with(user(principal("BUSINESS_PARTNER"))).param("page", "-1"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(incidents);
    }

    @Test void partnerCannotEditConfirmedIndicators() throws Exception {
        mvc.perform(get("/api/moderator/confirmed-indicators/5").with(user(principal("BUSINESS_PARTNER"))))
                .andExpect(status().isForbidden());
        verifyNoInteractions(confirmed);
    }

    @Test void administratorCanReadConfirmedIndicatorsButCannotRequestPartnerSuggestions() throws Exception {
        mvc.perform(get("/api/moderator/confirmed-indicators/5").with(user(principal("ADMINISTRATOR"))))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
        verify(confirmed).detail(5L);

        mvc.perform(post("/api/moderator/confirmed-indicators/partner-suggestions")
                .with(user(principal("ADMINISTRATOR"))).contentType("application/json").content("{\"reportId\":1}"))
                .andExpect(status().isForbidden());
        verify(confirmed, never()).suggestPartners(any());
    }

    @Test void suggestionsRequireExactlyOneSource() throws Exception {
        mvc.perform(post("/api/moderator/confirmed-indicators/partner-suggestions")
                .with(user(principal("MODERATOR"))).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.isSuccess").value(false));
        mvc.perform(post("/api/moderator/confirmed-indicators/partner-suggestions")
                .with(user(principal("MODERATOR"))).contentType("application/json").content("{\"reportId\":1,\"disputeId\":2}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(confirmed);
    }

    @Test void suggestionsAreNotPaginatedAndNeedModeratorRole() throws Exception {
        when(confirmed.suggestPartners(any())).thenReturn(List.of(
                new PartnerSuggestionResponse(7L, "VMOS", List.of("Tên thương hiệu xuất hiện trong nội dung hồ sơ"))));
        mvc.perform(post("/api/moderator/confirmed-indicators/partner-suggestions")
                .with(user(principal("MODERATOR"))).contentType("application/json").content("{\"reportId\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].name").value("VMOS"))
                .andExpect(jsonPath("$.data[0].reasons[0]").exists()).andExpect(jsonPath("$.data.totalPages").doesNotExist());
        mvc.perform(post("/api/moderator/confirmed-indicators/partner-suggestions")
                .with(user(principal("BUSINESS_PARTNER"))).contentType("application/json").content("{\"reportId\":1}"))
                .andExpect(status().isForbidden());
    }

    private UserPrincipal principal(String role) {
        return UserPrincipal.builder().id(10L).username("account@example.test").email("account@example.test")
                .role(role).authorities(List.of(new SimpleGrantedAuthority("ROLE_" + role))).build();
    }
}
