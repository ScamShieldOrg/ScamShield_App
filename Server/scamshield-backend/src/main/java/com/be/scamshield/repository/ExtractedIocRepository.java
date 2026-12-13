package com.be.scamshield.repository;

import com.be.scamshield.entity.ExtractedIoc;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExtractedIocRepository extends JpaRepository<ExtractedIoc, Long> {
    void deleteByCheckRequestId(Long id);
}
