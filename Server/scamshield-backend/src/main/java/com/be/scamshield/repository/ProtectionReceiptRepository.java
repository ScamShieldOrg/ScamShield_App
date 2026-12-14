package com.be.scamshield.repository;

import com.be.scamshield.entity.ProtectionReceipt;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface ProtectionReceiptRepository extends JpaRepository<ProtectionReceipt,Long> {
    Optional<ProtectionReceipt> findByOwnerIdAndOperationId(Long owner, UUID operation);
}
