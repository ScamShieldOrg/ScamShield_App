package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.*;
import jakarta.validation.constraints.Min;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "quota_policies")
@Check(constraints = "(max_checks_per_day IS NULL OR max_checks_per_day >= 0) AND (max_reports_per_day IS NULL OR max_reports_per_day >= 0)")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QuotaPolicy {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "name", unique = true, nullable = false)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "rank_id", unique = true)
    private ReputationRank rank;

    @Column(name = "max_checks_per_day")
    @Min(0)
    private Integer maxChecksPerDay;

    @Column(name = "max_reports_per_day")
    @Min(0)
    private Integer maxReportsPerDay;

    @Column(name = "created_at", nullable = false)
    private java.time.LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private java.time.LocalDateTime updatedAt;

}
