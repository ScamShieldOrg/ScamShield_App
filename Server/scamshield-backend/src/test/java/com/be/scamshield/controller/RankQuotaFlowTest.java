package com.be.scamshield.controller;

import com.be.scamshield.entity.User;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.repository.ReputationRankRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IScamCheckQuotaService;
import com.be.scamshield.support.PostgresIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RankQuotaFlowTest extends PostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ReputationRankRepository ranks;
    @Autowired UserRepository users;
    @Autowired IScamCheckQuotaService quotas;
    @MockitoBean ScamCheckAiClient ai;

    @BeforeEach
    void seedActualMockTables() throws Exception {
        // Execute the actual INSERTs for this feature on Hibernate's disposable schema.
        String seed = Files.readString(Path.of("script/mock_data_vi.sql"));
        for (String table : new String[]{"roles", "reputation_ranks", "users", "quota_policies"}) {
            int start = seed.indexOf("INSERT INTO " + table + " (");
            jdbc.execute(seed.substring(start, seed.indexOf(';', start) + 1));
        }
        when(ai.scan(any(), any(), any(), anyBoolean())).thenReturn(ScamCheckAiClient.Result.failure("AI_UNAVAILABLE"));
    }

    @Test
    void actualMockRanksCoverAllBoundariesAndHaveCompletePolicies() throws Exception {
        for (int points : new int[]{0, 99, 100, 499, 500, 10000}) {
            String expected = points < 100 ? "Tân Binh" : points < 500 ? "Hiệp Sĩ" : "Thủ Lĩnh";
            assertThat(ranks.findRankByPoints(points).orElseThrow().getName()).isEqualTo(expected);
        }
        String[] emails = {"nguyenvana@gmail.com", "linh.pham@gmail.com", "duc.quota@scamshield.test"};
        for (int i = 0; i < emails.length; i++) {
            User owner = users.findByEmail(emails[i]).orElseThrow();
            mvc.perform(get("/api/users/me/reputation").with(user(UserPrincipal.create(owner))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.quota.limit").value((i + 1) * 10))
                    .andExpect(jsonPath("$.data.ranks.length()").value(3))
                    .andExpect(jsonPath("$.data.quota.resetsAt").value(org.hamcrest.Matchers.endsWith("+07:00")));
        }
        assertThat(jdbc.queryForList("select max_reports_per_day from quota_policies where rank_id is not null", Integer.class))
                .containsExactlyInAnyOrder(10, 10, 10);
        assertThat(jdbc.queryForObject("select max_checks_per_day from quota_policies where name = 'GUEST'", Integer.class)).isEqualTo(5);
    }

    @Test
    void lastCheckConsumesOneRetryConsumesAnotherAndHistoryIsFree() throws Exception {
        User owner = users.findByEmail("nguyenvana@gmail.com").orElseThrow();
        var principal = UserPrincipal.create(owner);
        // Two independent submissions with identical text each count, including UNKNOWN.
        for (int i = 0; i < 2; i++) mvc.perform(post("/api/scam-checks").with(user(principal))
                .contentType(MediaType.APPLICATION_JSON).content("{\"inputType\":\"MESSAGE\",\"content\":\"Nội dung cần kiểm tra\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.verdict").value("UNKNOWN"));
        assertThat(quotas.getUserQuota(owner).used()).isEqualTo(2);
        long checkId = jdbc.queryForObject("select min(id) from check_requests where user_id = ?", Long.class, owner.getId());
        mvc.perform(get("/api/scam-checks/{id}", checkId).with(user(principal))).andExpect(status().isOk());
        assertThat(quotas.getUserQuota(owner).used()).isEqualTo(2);
        for (int i = 2; i < 10; i++) quotas.reserve(owner, null);
        long before = jdbc.queryForObject("select count(*) from check_requests", Long.class);
        mvc.perform(post("/api/scam-checks").with(user(principal)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"inputType\":\"MESSAGE\",\"content\":\"Yêu cầu vượt hạn mức\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.data.code").value("QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.data.quota.remaining").value(0));
        assertThat(jdbc.queryForObject("select count(*) from check_requests", Long.class)).isEqualTo(before);
        owner.setReputationPoints(100);
        owner.setReputationRank(ranks.findRankByPoints(100).orElseThrow());
        users.saveAndFlush(owner);
        mvc.perform(get("/api/users/me/scam-check-quota").with(user(principal))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.limit").value(20)).andExpect(jsonPath("$.data.used").value(10))
                .andExpect(jsonPath("$.data.remaining").value(10));
    }

    @Test
    void endpointsRequireAuthenticationAndRejectInactiveAccounts() throws Exception {
        mvc.perform(get("/api/users/me/reputation")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me/scam-check-quota")).andExpect(status().isUnauthorized());
        User owner = users.findByEmail("nguyenvana@gmail.com").orElseThrow();
        owner.setStatus("SUSPENDED");
        users.saveAndFlush(owner);
        mvc.perform(get("/api/users/me/reputation").with(user(UserPrincipal.create(owner)))).andExpect(status().isForbidden());
    }

    @Test
    void incompleteOrOverlappingPoliciesDoNotAdvertiseInventedBenefits() throws Exception {
        User owner = users.findByEmail("nguyenvana@gmail.com").orElseThrow();
        jdbc.update("update reputation_ranks set min_points = 99 where name = ?", "Hiệp Sĩ");
        mvc.perform(get("/api/users/me/reputation").with(user(UserPrincipal.create(owner))))
                .andExpect(status().isServiceUnavailable());
    }
}
