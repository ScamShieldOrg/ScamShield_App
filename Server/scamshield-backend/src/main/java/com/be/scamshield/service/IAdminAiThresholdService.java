package com.be.scamshield.service;

import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.dto.request.AiThresholdReasonRequest;
import com.be.scamshield.dto.request.PreviewAiThresholdRequest;
import com.be.scamshield.dto.request.UpdateAiThresholdRequest;

public interface IAdminAiThresholdService {
    AdminAiThresholdStateResponse getState();

    AdminAiThresholdStateResponse update(UpdateAiThresholdRequest request, Long actorId);

    AdminAiThresholdStateResponse reset(AiThresholdReasonRequest request, Long actorId);

    AdminAiThresholdStateResponse rollback(int version, AiThresholdReasonRequest request, Long actorId);

    AdminAiThresholdPreviewResponse preview(PreviewAiThresholdRequest request);
}
