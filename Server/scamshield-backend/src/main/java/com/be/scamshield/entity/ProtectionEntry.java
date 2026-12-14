package com.be.scamshield.entity;

import com.be.scamshield.dto.ProtectionSync.Group;
import jakarta.persistence.*;
import lombok.*;
import java.util.UUID;

@Entity
@Getter @Setter
@Table(name="protection_entries", uniqueConstraints=@UniqueConstraint(columnNames={"owner_id","kind","item_key"}),
    indexes={@Index(columnList="owner_id,kind,revision"), @Index(columnList="expires_at")})
public class ProtectionEntry {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(name="owner_id",nullable=false)
    private Long ownerId;
    @Enumerated(EnumType.STRING)
    @Column(nullable=false)
    private Group kind;
    @Column(name="item_key",nullable=false,length=128)
    private String itemKey;
    private String itemValue;
    private long changedAt;
    private UUID operationId;
    private boolean deleted;
    private Long occurredAt;
    @Column(name="expires_at")
    private Long expiresAt;
    private long revision;
}
