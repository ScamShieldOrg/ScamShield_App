package com.be.scamshield.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationSchemaMigrationRunnerTest {

    @Mock
    private ObjectProvider<DataSource> dataSourceProvider;

    @Mock
    private ObjectProvider<JdbcTemplate> jdbcTemplateProvider;

    @Mock
    private DataSource dataSource;

    @Mock
    private Connection connection;

    @Mock
    private DatabaseMetaData metaData;

    @Mock
    private JdbcTemplate jdbcTemplate;

    @Test
    @SuppressWarnings("unchecked")
    void widensVarcharNotificationMessageColumnToTextOnPostgres() throws Exception {
        when(dataSourceProvider.getIfAvailable()).thenReturn(dataSource);
        when(jdbcTemplateProvider.getIfAvailable()).thenReturn(jdbcTemplate);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.getMetaData()).thenReturn(metaData);
        when(metaData.getDatabaseProductName()).thenReturn("PostgreSQL");
        when(jdbcTemplate.query(eq(NotificationSchemaMigrationRunner.LOOKUP_COLUMN_TYPE_SQL), any(ResultSetExtractor.class)))
                .thenReturn("character varying");

        new NotificationSchemaMigrationRunner(dataSourceProvider, jdbcTemplateProvider)
                .run(new DefaultApplicationArguments());

        verify(jdbcTemplate).execute(NotificationSchemaMigrationRunner.ALTER_MESSAGE_TO_TEXT_SQL);
    }

    @Test
    @SuppressWarnings("unchecked")
    void skipsAlterWhenNotificationMessageColumnIsAlreadyText() throws Exception {
        when(dataSourceProvider.getIfAvailable()).thenReturn(dataSource);
        when(jdbcTemplateProvider.getIfAvailable()).thenReturn(jdbcTemplate);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.getMetaData()).thenReturn(metaData);
        when(metaData.getDatabaseProductName()).thenReturn("PostgreSQL");
        when(jdbcTemplate.query(eq(NotificationSchemaMigrationRunner.LOOKUP_COLUMN_TYPE_SQL), any(ResultSetExtractor.class)))
                .thenReturn("text");

        new NotificationSchemaMigrationRunner(dataSourceProvider, jdbcTemplateProvider)
                .run(new DefaultApplicationArguments());

        verify(jdbcTemplate, never()).execute(NotificationSchemaMigrationRunner.ALTER_MESSAGE_TO_TEXT_SQL);
    }
}
