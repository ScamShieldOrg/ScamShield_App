package com.be.scamshield.config;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class ReportAudioEvidenceMigrationRunner implements ApplicationRunner {
    private final JdbcTemplate jdbcTemplate;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Boolean hasLegacyColumn = jdbcTemplate.queryForObject("""
                select exists (
                    select 1 from information_schema.columns
                    where table_schema = current_schema() and table_name = 'reports'
                      and column_name = 'audio_recording_id'
                )
                """, Boolean.class);
        if (!Boolean.TRUE.equals(hasLegacyColumn)) {
            return;
        }

        // Serialize copying with other application instances before clearing the legacy links.
        jdbcTemplate.execute("lock table reports in share row exclusive mode");
        jdbcTemplate.update("""
                insert into report_evidence (report_id, evidence_type, audio_recording_id,
                                             audio_removal_pending, created_at)
                select r.id, 'AUDIO', r.audio_recording_id, r.audio_removal_pending, r.created_at
                from reports r
                where r.audio_recording_id is not null
                  and not exists (select 1 from report_evidence e where e.report_id = r.id
                                  and e.evidence_type = 'AUDIO')
                """);
        jdbcTemplate.update("""
                update reports r set audio_recording_id = null, audio_removal_pending = null
                where exists (select 1 from report_evidence e where e.report_id = r.id
                              and e.evidence_type = 'AUDIO' and e.audio_recording_id = r.audio_recording_id)
                """);
    }
}
