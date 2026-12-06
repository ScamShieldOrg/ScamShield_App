package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.*;
import jakarta.validation.constraints.Min;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "reputation_ranks")
@Check(constraints = "min_points >= 0 AND (max_points IS NULL OR max_points >= min_points)")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReputationRank {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "name", unique = true, nullable = false)
    private String name;

    @Column(name = "min_points", nullable = false)
    @Min(0)
    private Integer minPoints;

    @Column(name = "max_points")
    private Integer maxPoints;

    @Column(name = "description")
    private String description;

}
