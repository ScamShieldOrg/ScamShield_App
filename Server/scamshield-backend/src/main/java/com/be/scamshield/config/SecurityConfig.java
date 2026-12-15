package com.be.scamshield.config;

import com.be.scamshield.security.CustomAccessDeniedHandler;
import com.be.scamshield.security.CustomUserDetailsService;
import com.be.scamshield.security.JwtAuthenticationEntryPoint;
import com.be.scamshield.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpMethod;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;
import jakarta.servlet.DispatcherType;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private final CustomUserDetailsService userDetailsService;
    private final JwtAuthenticationEntryPoint unauthorizedHandler;
    private final CustomAccessDeniedHandler accessDeniedHandler;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    @Value("${app.cors.allowed-origin:http://localhost:3001}")
    private String allowedOrigin;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public DaoAuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authConfig) throws Exception {
        return authConfig.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        List<String> origins = new java.util.ArrayList<>(List.of(
                "http://localhost:3000",
                "http://localhost:3001",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:3001"
        ));
        if (allowedOrigin != null && !allowedOrigin.isBlank()) {
            for (String origin : allowedOrigin.split(",")) {
                String trimmed = origin.trim();
                if (!trimmed.isEmpty() && !origins.contains(trimmed)) {
                    origins.add(trimmed);
                }
            }
        }
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedOriginPatterns(List.of(
                "http://localhost:*",
                "http://127.0.0.1:*"
        ));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", "Accept", "Origin", "X-Guest-Session", "X-Domain-CSRF"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, Environment environment) throws Exception {
        boolean testUiEnabled = environment.acceptsProfiles(Profiles.of("dev", "test"));
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .exceptionHandling(exception -> exception
                        .authenticationEntryPoint(unauthorizedHandler)
                        .accessDeniedHandler(accessDeniedHandler)
                )
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()
                        .requestMatchers("/firebase-otp-test.html", "/firebase-otp-test.js")
                            .access((authentication, context) -> new AuthorizationDecision(testUiEnabled))
                        .requestMatchers(HttpMethod.POST, "/api/partners/registrations").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/partners/domain-verification").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/partners/domain-verification/challenge",
                                "/api/partners/domain-verification/check", "/api/partners/domain-verification/recovery/request-otp",
                                "/api/partners/domain-verification/recovery/verify-otp").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/partners/registrations/precheck",
                                "/api/partners/registrations/finalize").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/partners/registrations/*/status").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/partners/registrations/domain-availability").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/partners/registrations/*/refresh",
                                "/api/partners/registrations/*/uploads/*/renew").permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/api/guest/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/public/disputes").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/public/disputes/track").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/scam-checks").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/scam-checks/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/summary", "/api/dashboard/filters").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/resources/blacklist", "/api/resources/blacklist/*/image",
                                "/api/resources/blacklist/*/images", "/api/resources/whitelist",
                                "/api/resources/community-feed").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/education-hub", "/api/education-hub/filters",
                                "/api/education-hub/contents", "/api/education-hub/contents/*").permitAll()
                        .requestMatchers(
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/api/v1/scam-check/ping"
                        ).permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMINISTRATOR")
                        .requestMatchers("/api/moderator/disputes/**", "/api/moderator/reports/**")
                            .hasAnyRole("MODERATOR", "ADMINISTRATOR")
                        .requestMatchers(HttpMethod.GET, "/api/moderator/confirmed-indicators/*")
                            .hasAnyRole("MODERATOR", "ADMINISTRATOR")
                        .requestMatchers("/api/moderator/**").hasRole("MODERATOR")
                        .requestMatchers("/api/partner/**").hasRole("BUSINESS_PARTNER")
                        .anyRequest().authenticated()
                );

        http.authenticationProvider(authenticationProvider());
        http.addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
