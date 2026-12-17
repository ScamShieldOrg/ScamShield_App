package com.be.scamshield.service;

import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse;

public interface IDataCollectorService {
    DataCollectorStatusResponse getStatus();

    DataCollectorStatusResponse triggerRun(DataCollectorRunRequest request, String triggerType, Long actorUserId);
}
