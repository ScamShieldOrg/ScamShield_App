package com.be.scamshield.controller;

import com.be.scamshield.config.*;
import com.be.scamshield.security.*;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.service.PartnerDomainVerificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(PartnerDomainVerificationController.class)
@Import({SecurityConfig.class, DomainVerificationCookies.class, DomainVerificationProperties.class,
        JwtAuthenticationEntryPoint.class, CustomAccessDeniedHandler.class})
class PartnerDomainVerificationControllerTest {
    private static final String URL = "/api/partners/domain-verification";
    @Autowired MockMvc mvc;
    @MockitoBean PartnerDomainVerificationService service;
    @MockitoBean JwtTokenProvider tokenProvider;
    @MockitoBean CustomUserDetailsService details;

    @Test void guestNeedsValidCapabilityEvenThoughEndpointDoesNotRequireJwt() throws Exception {
        when(service.current(null)).thenThrow(new UnauthorizedException("Cần xác thực OTP"));
        mvc.perform(get(URL)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.isSuccess").value(false));
    }

    @Test void crossSiteAndMissingOriginCannotTriggerDnsOrRecovery() throws Exception {
        mvc.perform(post(URL + "/check").header("Origin", "https://evil.example")
                .header("X-Requested-With", "ScamShield")).andExpect(status().isForbidden());
        mvc.perform(post(URL + "/check").header("X-Requested-With", "ScamShield"))
                .andExpect(status().isForbidden());
        mvc.perform(post(URL + "/check").header("Origin", "http://localhost:3001"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test void configuredOriginCanSendCsrfHeaderDuringPreflight() throws Exception {
        mvc.perform(options(URL + "/check").header("Origin", "http://localhost:3001")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "content-type,x-domain-csrf,x-requested-with"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }

    @Test void recoveryValidatesInputsBeforeCallingService() throws Exception {
        mvc.perform(post(URL + "/recovery/verify-otp").header("Origin", "http://localhost:3001")
                .header("X-Requested-With", "ScamShield").contentType(MediaType.APPLICATION_JSON)
                .content("{\"taxCode\":\"not-a-tax-code\",\"phoneNumber\":\"0912345678\",\"otp\":\"bad\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test void noStoreIsPresentOnSuccessfulCurrentRead() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
    }
}
