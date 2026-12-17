package com.be.scamshield.service;

import java.util.List;
import com.be.scamshield.dto.ProtectionSync.*;

public interface IProtectionService {
    ChangesPage pull(Long owner, Group group, long cursor, int limit);
    Feed push(Long owner, Batch batch);
    void expire(Long owner);
    void removeSyncedMessages(Long owner, List<Long> checkIds);
}
