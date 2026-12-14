package com.be.scamshield.service;

import com.be.scamshield.dto.admin.AdminCommunityImportResponse;
import com.be.scamshield.dto.request.AdminCommunityImportRequest;

public interface IAdminCommunityImportService {

    AdminCommunityImportResponse importBatch(Long adminUserId, AdminCommunityImportRequest request);
}
