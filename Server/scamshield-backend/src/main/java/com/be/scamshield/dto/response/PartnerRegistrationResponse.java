package com.be.scamshield.dto.response;

import com.be.scamshield.constant.PartnerVerificationStatus;
import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.ToString;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
public class PartnerRegistrationResponse {
    @JsonIgnore
    @ToString.Exclude
    private String domainAccessToken;
    // Kept for API compatibility: this is now the PartnerProfile ID.
    private Long registrationId;
    private Long userId;
    private PartnerVerificationStatus verificationStatus;
    private LocalDateTime submittedAt;
    private PartnerBusinessVerificationResponse businessVerification;

    public PartnerRegistrationResponse(Long registrationId, Long userId,
                                       PartnerVerificationStatus verificationStatus, LocalDateTime submittedAt,
                                       PartnerBusinessVerificationResponse businessVerification) {
        this.registrationId = registrationId;
        this.userId = userId;
        this.verificationStatus = verificationStatus;
        this.submittedAt = submittedAt;
        this.businessVerification = businessVerification;
    }

    public PartnerRegistrationResponse(Long registrationId, Long userId,
                                       PartnerVerificationStatus verificationStatus, LocalDateTime submittedAt) {
        this(registrationId, userId, verificationStatus, submittedAt, null);
    }
}
