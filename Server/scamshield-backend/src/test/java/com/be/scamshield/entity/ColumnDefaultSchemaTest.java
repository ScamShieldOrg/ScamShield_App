package com.be.scamshield.entity;

import jakarta.persistence.Entity;
import org.hibernate.boot.Metadata;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.model.relational.internal.SqlStringGenerationContextImpl;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.hibernate.dialect.PostgreSQLDialect;
import org.hibernate.engine.jdbc.env.spi.JdbcEnvironment;
import org.hibernate.tool.schema.extract.spi.ColumnInformation;
import org.hibernate.tool.schema.extract.spi.TableInformation;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;

import java.sql.Types;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ColumnDefaultSchemaTest {
    private static StandardServiceRegistry registry;
    private static Metadata metadata;

    @BeforeAll
    static void buildMetadataWithoutDatabase() throws ClassNotFoundException {
        registry = new StandardServiceRegistryBuilder()
                .applySetting("hibernate.dialect", PostgreSQLDialect.class.getName())
                .applySetting("hibernate.boot.allow_jdbc_metadata_access", false)
                .build();
        var sources = new MetadataSources(registry);
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        for (var candidate : scanner.findCandidateComponents("com.be.scamshield.entity")) {
            sources.addAnnotatedClass(Class.forName(candidate.getBeanClassName()));
        }
        metadata = sources.buildMetadata();
    }

    @AfterAll
    static void closeRegistry() {
        StandardServiceRegistryBuilder.destroy(registry);
    }

    @ParameterizedTest
    @CsvSource({
            "Dispute, priority, 'NORMAL'",
            "PartnerDocument, storageStatus, 'READY'",
            "PartnerProfile, documentVerificationStatus, 'NOT_REQUIRED'",
            "PartnerProfile, documentVerificationAttempts, 0",
            "PartnerProfile, legalRepresentative, true",
            "User, isPhoneVerified, false",
            "EducationArticle, displayOrder, 0",
            "ConfirmedIndicator, version, 0"
    })
    void defaultsAreKeptForCreationButExcludedFromTypeChanges(String entity, String property, String defaultValue) {
        var binding = metadata.getEntityBinding("com.be.scamshield.entity." + entity);
        var table = binding.getTable();
        var column = binding.getProperty(property).getValue().getColumns().getFirst();
        var dialect = new PostgreSQLDialect();
        var context = SqlStringGenerationContextImpl.forTests(registry.getService(JdbcEnvironment.class));

        String expectedDefault = switch (defaultValue) {
            case "NORMAL", "READY", "NOT_REQUIRED" -> "'" + defaultValue + "'";
            default -> defaultValue;
        };
        assertThat(column.getDefaultValue()).isEqualTo(expectedDefault);
        assertThat(dialect.getTableExporter().getSqlCreateStrings(table, metadata, context))
                .anySatisfy(sql -> assertThat(sql).contains(column.getName() + " " + column.getSqlType(metadata)
                        + " default " + expectedDefault));

        // Simulate an existing column with a different type, forcing the startup update path.
        var existingColumn = mock(ColumnInformation.class);
        when(existingColumn.getTypeCode()).thenReturn(Types.OTHER);
        when(existingColumn.getTypeName()).thenReturn("uuid");
        var existingTable = mock(TableInformation.class);
        when(existingTable.getColumn(column.getNameIdentifier(metadata.getDatabase()))).thenReturn(existingColumn);

        assertThat(dialect.getTableMigrator().getSqlAlterStrings(table, metadata, existingTable, context))
                .anySatisfy(sql -> assertThat(sql).contains("alter column " + column.getName()
                        + " set data type " + column.getSqlType(metadata)).doesNotContain("default"));
    }

    @Test
    void notificationMessageMapsToText() {
        var binding = metadata.getEntityBinding(Notification.class.getName());
        var table = binding.getTable();
        var column = binding.getProperty("message").getValue().getColumns().getFirst();
        var dialect = new PostgreSQLDialect();
        var context = SqlStringGenerationContextImpl.forTests(registry.getService(JdbcEnvironment.class));

        assertThat(column.getSqlType(metadata)).isEqualTo("text");
        assertThat(dialect.getTableExporter().getSqlCreateStrings(table, metadata, context))
                .anySatisfy(sql -> assertThat(sql).contains("message text not null"));
    }
}
