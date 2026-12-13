package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.*;
import java.util.UUID;

@Entity
@Getter @NoArgsConstructor
@Table(name="protection_receipts", uniqueConstraints=@UniqueConstraint(columnNames={"owner_id","operation_id"}))
public class ProtectionReceipt {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(name="owner_id",nullable=false)
    private Long ownerId;
    @Column(name="operation_id",nullable=false)
    private UUID operationId;
    private String digest;

    public ProtectionReceipt(Long user, UUID operation, String digest) {
        this.ownerId = user;
        this.operationId = operation;
        this.digest = digest;
    }
}
