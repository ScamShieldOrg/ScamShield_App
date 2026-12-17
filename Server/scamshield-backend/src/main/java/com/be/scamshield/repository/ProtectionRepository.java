package com.be.scamshield.repository;

import com.be.scamshield.entity.ProtectionEntry;
import com.be.scamshield.dto.ProtectionSync.Group;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.domain.Pageable;
import java.util.*;

public interface ProtectionRepository extends JpaRepository<ProtectionEntry, Long> {
    long countByOwnerIdAndKind(Long owner, Group kind);
    long countByOwnerIdAndKindAndRevisionLessThanEqual(Long owner, Group kind, long revision);
    Optional<ProtectionEntry> findByOwnerIdAndKindAndItemKey(Long owner, Group kind, String key);
    List<ProtectionEntry> findByOwnerIdAndKindAndRevisionGreaterThanOrderByRevision(Long owner, Group kind, long cursor, Pageable page);
    List<ProtectionEntry> findByOwnerIdAndKindAndItemKeyInAndDeletedFalse(Long owner, Group kind, List<String> keys);
    List<ProtectionEntry> findByOwnerIdAndExpiresAtIsNotNull(Long owner);
    List<ProtectionEntry> findByOwnerIdAndExpiresAtLessThanEqual(Long owner, long now);
    @Query("select distinct p.ownerId from ProtectionEntry p where p.expiresAt <= ?1")
    List<Long> expiredOwners(long now, Pageable page);
    @Query("select coalesce(max(p.revision),0) from ProtectionEntry p where p.ownerId = ?1")
    long latest(Long owner);
}
