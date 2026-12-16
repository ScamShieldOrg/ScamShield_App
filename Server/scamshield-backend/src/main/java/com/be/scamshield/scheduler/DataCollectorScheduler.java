package com.be.scamshield.scheduler;

import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.service.IDataCollectorService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Scheduled job to periodically collect new Vietnamese community scam data (only-new mode).
 */
@Component
@ConditionalOnProperty(name = "app.data-collector.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
@Slf4j
public class DataCollectorScheduler {

    private final IDataCollectorService dataCollectorService;

    @Value("${app.data-collector.default-site:tinnhiemmang-blacklist}")
    private String defaultSite;

    @Value("${app.data-collector.default-pages:2}")
    private int defaultPages;

    @Scheduled(cron = "${app.data-collector.cron:0 0 2 * * SUN}", zone = "Asia/Ho_Chi_Minh")
    public void runScheduledCollection() {
        log.info("[DataCollectorScheduler] Starting scheduled incremental scam data collection...");
        DataCollectorRunRequest request = new DataCollectorRunRequest();
        request.setRunCrawler(true);
        request.setSite(defaultSite);
        request.setMaxPages(defaultPages);
        request.setOnlyNew(true);

        try {
            dataCollectorService.triggerRun(request, "CRON", null);
        } catch (Exception ex) {
            log.warn("[DataCollectorScheduler] Scheduled run failed: {}", ex.getMessage());
        }
    }
}
