package com.be.scamshield.service;

public interface IDisputeEmailService {

    void sendDisputeResolution(
            Long disputeId,
            String recipientEmail,
            String recipientName,
            String indicatorDisplay,
            boolean retracted,
            String resolutionReason
    );
}
