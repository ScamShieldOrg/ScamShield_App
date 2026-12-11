package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.entity.*;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.MediaType;
import java.time.*;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class PartnerDashboardPersistenceTest extends PostgresIntegrationTest {
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 11, 28, 14, 0);
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    @Autowired EntityManager em;
    @Autowired MockMvc mvc;
    @MockitoBean Clock clock;
    @MockitoBean ScamCheckAiClient ai;
    private User owner;
    private User other;
    private User moderator;
    private PartnerProfile partner;
    private PartnerProfile otherPartner;
    private int sequence;

    @BeforeEach void setup() {
        when(clock.getZone()).thenReturn(ZONE);
        when(clock.instant()).thenReturn(NOW.atZone(ZONE).toInstant());
        when(clock.withZone(ZONE)).thenReturn(Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
        owner = account("partner-one", "BUSINESS_PARTNER");
        other = account("partner-two", "BUSINESS_PARTNER");
        moderator = account("reviewer", "MODERATOR");
        partner = profile(owner, "Brand One");
        otherPartner = profile(other, "Brand Two");
    }

    @Test void ownershipPrivacyAndVerificationAreEnforced() throws Exception {
        var own = incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW, true);
        incident(otherPartner, ConfirmedIndicatorStatus.ACTIVE, NOW, true);
        incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW, false);
        mvc.perform(get("/api/partner/incidents").with(user(UserPrincipal.create(owner)))
                .param("partnerId", otherPartner.getId().toString()))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.totalItems").value(1))
                .andExpect(jsonPath("$.data.data[0].id").value(own.getId()))
                .andExpect(jsonPath("$.data.data[0].sourceReport").doesNotExist())
                .andExpect(jsonPath("$.data.data[0].partnerReviewedBy").doesNotExist());
        mvc.perform(get("/api/partner/incidents/" + own.getId()).with(user(UserPrincipal.create(other))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/partner/incidents")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/partner/incidents").with(user(UserPrincipal.create(moderator))))
                .andExpect(status().isForbidden());
        partner.setVerificationStatus(PartnerVerificationStatus.PENDING);
        em.flush();
        mvc.perform(get("/api/partner/incidents/" + own.getId()).with(user(UserPrincipal.create(owner))))
                .andExpect(status().isForbidden());
    }

    @Test void filtersIncludeEndDateAndSummaryIgnoresStatus() throws Exception {
        incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW.withHour(23).withMinute(59), true);
        incident(partner, ConfirmedIndicatorStatus.RETRACTED, NOW, true);
        incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW.plusDays(1), true);
        mvc.perform(get("/api/partner/incidents").with(user(UserPrincipal.create(owner)))
                .param("confirmedFrom", "2026-11-28").param("confirmedTo", "2026-11-28").param("status", "ACTIVE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalItems").value(1));
        mvc.perform(get("/api/partner/incidents/summary").with(user(UserPrincipal.create(owner)))
                .param("confirmedFrom", "2026-11-28").param("confirmedTo", "2026-11-28").param("status", "ACTIVE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.active").value(1))
                .andExpect(jsonPath("$.data.retracted").value(1)).andExpect(jsonPath("$.data.total").value(2));
    }

    @Test void confirmedIncidentCannotBePatchedAfterApproval() throws Exception {
        var incident = incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW, true);
        mvc.perform(patch("/api/moderator/confirmed-indicators/" + incident.getId())
                .with(user(UserPrincipal.create(moderator))).contentType(MediaType.APPLICATION_JSON)
                .content("{\"impersonatedPartnerId\":" + otherPartner.getId() + "}"))
                .andExpect(status().isMethodNotAllowed());
        assertThat(incident.getImpersonatedPartner().getId()).isEqualTo(partner.getId());
    }

    @Test void retractKeepsHistoryAndRemovesActiveCount() throws Exception {
        var incident = incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW, true);
        var dispute = dispute(incident);
        mvc.perform(put("/api/moderator/disputes/" + dispute.getId()).with(user(UserPrincipal.create(moderator)))
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"verdict":"RETRACT","reasonCode":"OWNERSHIP_VERIFIED_FALSE_POSITIVE",
                 "reason":"Counter evidence establishes that the scam confirmation was incorrect"}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.resolutionAction").value("RETRACT"))
                .andExpect(jsonPath("$.data.resolutionReasonCode").value("OWNERSHIP_VERIFIED_FALSE_POSITIVE"));
        mvc.perform(get("/api/partner/incidents/summary").with(user(UserPrincipal.create(owner))))
                .andExpect(jsonPath("$.data.active").value(0)).andExpect(jsonPath("$.data.retracted").value(1));
        mvc.perform(get("/api/partner/incidents/" + incident.getId()).with(user(UserPrincipal.create(owner))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("RETRACTED"));
    }

    @Test void disputeBrandCorrectionIsRejected() throws Exception {
        var incident = incident(partner, ConfirmedIndicatorStatus.ACTIVE, NOW, true);
        var dispute = dispute(incident);
        mvc.perform(put("/api/moderator/disputes/" + dispute.getId()).with(user(UserPrincipal.create(moderator)))
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"verdict":"CORRECT_PARTNER","reasonCode":"OWNERSHIP_VERIFIED_FALSE_POSITIVE",
                 "reason":"Counter evidence proves the initial brand association was mistaken"}
                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("Phán quyết không hợp lệ: CORRECT_PARTNER")));
        assertThat(incident.getStatus()).isEqualTo(ConfirmedIndicatorStatus.ACTIVE);
        assertThat(incident.getImpersonatedPartner().getId()).isEqualTo(partner.getId());
        assertThat(dispute.getStatus()).isEqualTo(DisputeStatus.PENDING);
    }

    private User account(String name, String roleName) {
        var roles = em.createQuery("SELECT r FROM Role r WHERE r.name = :name", Role.class).setParameter("name", roleName).getResultList();
        var role = roles.isEmpty() ? Role.builder().name(roleName).build() : roles.getFirst();
        if (role.getId() == null) em.persist(role);
        var u = User.builder().fullName(name).email(name + "@dashboard.test").phoneNumber("090" + (++sequence) + "000001")
                .passwordHash("test-only").role(role).status("ACTIVE").build();
        em.persist(u);
        return u;
    }

    private PartnerProfile profile(User user, String brand) {
        var p = PartnerProfile.builder().user(user).brandName(brand).legalName(brand)
                .verificationStatus(PartnerVerificationStatus.VERIFIED).createdAt(NOW).build();
        em.persist(p);
        return p;
    }

    private ConfirmedIndicator incident(PartnerProfile p, ConfirmedIndicatorStatus status, LocalDateTime time, boolean reviewed) {
        var indicator = Indicator.builder().type(IndicatorType.URL).normalizedValue("fake-" + (++sequence) + ".example")
                .createdAt(time).updatedAt(time).build();
        em.persist(indicator);
        var c = ConfirmedIndicator.builder().indicator(indicator).impersonatedPartner(p).status(status)
                .confirmedByUser(moderator).confirmedAt(time).publicReason("Reviewed public reason")
                .publicEvidenceSummary(reviewed ? "Sanitized evidence summary" : null)
                .partnerReviewedBy(reviewed ? moderator : null).partnerReviewedAt(reviewed ? time : null).build();
        if (status == ConfirmedIndicatorStatus.RETRACTED) c.setRetractedAt(time.plusMinutes(1));
        em.persist(c);
        em.flush();
        return c;
    }

    private Dispute dispute(ConfirmedIndicator c) {
        var d = Dispute.builder().confirmedIndicator(c).submittedByUser(owner).status(DisputeStatus.PENDING)
                .reason("Evidence for this brand is incorrect").createdAt(NOW).build();
        em.persist(d);
        em.flush();
        return d;
    }
}
