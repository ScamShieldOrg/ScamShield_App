package com.be.scamshield.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.Locale;

/**
 * Ensures existing PostgreSQL databases widen {@code notifications.message} from varchar(255) to text,
 * because Hibernate's {@code ddl-auto: update} does not alter existing varchar columns to text.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class NotificationSchemaMigrationRunner implements ApplicationRunner {

    static final String LOOKUP_COLUMN_TYPE_SQL = """
            SELECT data_type
            FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'notifications'
              AND column_name = 'message'
            """;

    static final String ALTER_MESSAGE_TO_TEXT_SQL =
            "ALTER TABLE notifications ALTER COLUMN message TYPE text";

    private final ObjectProvider<DataSource> dataSourceProvider;
    private final ObjectProvider<JdbcTemplate> jdbcTemplateProvider;

    @Override
    public void run(ApplicationArguments args) {
        DataSource dataSource = dataSourceProvider != null ? dataSourceProvider.getIfAvailable() : null;
        JdbcTemplate jdbcTemplate = jdbcTemplateProvider != null ? jdbcTemplateProvider.getIfAvailable() : null;
        if (dataSource == null || jdbcTemplate == null) {
            return;
        }

        try (Connection connection = dataSource.getConnection()) {
            String productName = connection.getMetaData().getDatabaseProductName();
            if (productName == null || !productName.toLowerCase(Locale.ROOT).contains("postgresql")) {
                return;
            }
        } catch (Exception ex) {
            log.warn("Could not inspect database metadata for notifications.message migration: {}", ex.getMessage());
            return;
        }

        try {
            String dataType = jdbcTemplate.query(
                    LOOKUP_COLUMN_TYPE_SQL,
                    rs -> rs.next() ? rs.getString(1) : null
            );
            if (dataType != null && !"text".equalsIgnoreCase(dataType)) {
                jdbcTemplate.execute(ALTER_MESSAGE_TO_TEXT_SQL);
                log.info("Upgraded notifications.message column from {} to text", dataType);
            }
        } catch (Exception ex) {
            log.warn("Could not upgrade notifications.message column to text: {}", ex.getMessage());
        }
    }
}
