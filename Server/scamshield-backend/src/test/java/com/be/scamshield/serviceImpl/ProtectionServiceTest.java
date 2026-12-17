package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.ProtectionSync.*;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.repository.*;
import org.junit.jupiter.api.Test;
import java.time.Duration;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProtectionServiceTest {
    private final ProtectionRepository rows = mock(ProtectionRepository.class);
    private final ProtectionReceiptRepository receipts = mock(ProtectionReceiptRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final AudioRecordingRepository audio = mock(AudioRecordingRepository.class);
    private final CheckRequestRepository checks = mock(CheckRequestRepository.class);
    private final CheckVerdictRepository verdicts = mock(CheckVerdictRepository.class);
    private final ExtractedIocRepository iocs = mock(ExtractedIocRepository.class);
    private final ProtectionServiceImpl service = new ProtectionServiceImpl(rows, receipts, users, audio, checks, verdicts, iocs);
    private final User owner = User.builder().id(7L).build();
    private final long now = System.currentTimeMillis();

    ProtectionServiceTest() {
        when(users.findByIdForUpdate(7L)).thenReturn(Optional.of(owner));
    }

    @Test void delayedBlockAndRepeatedRequestCannotUndoUnblock() {
        var row = new ProtectionEntry();
        row.setKind(Group.BLOCK);
        row.setItemKey("123");
        row.setDeleted(true);
        row.setOperationId(UUID.randomUUID());
        row.setChangedAt(now);
        when(rows.findByOwnerIdAndKindAndItemKey(7L, Group.BLOCK, "123")).thenReturn(Optional.of(row));
        var op = UUID.randomUUID();
        var batch = new Batch(List.of(new Change(op,Group.BLOCK,"123",now-1,false,null,null)));
        when(receipts.save(any())).thenAnswer(invocation -> {
            ProtectionReceipt receipt = invocation.getArgument(0);
            when(receipts.findByOwnerIdAndOperationId(7L, op)).thenReturn(Optional.of(receipt));
            return receipt;
        });
        assertTrue(service.push(7L,batch).items().getFirst().change().deleted());
        assertTrue(service.push(7L,batch).items().getFirst().change().deleted());
        assertThrows(ProtectionConflictException.class, () -> service.push(7L,
            new Batch(List.of(new Change(op,Group.BLOCK,"123",now,true,null,null)))));
        verify(rows,never()).saveAndFlush(any());
    }

    @Test void deletionPreservesMessageAndRequest() {
        var request = CheckRequest.builder().id(12L).inputType("MESSAGE").user(owner)
            .mobileAnalysis(true).rawInput("original").build();
        when(checks.findForUpdate(12L)).thenReturn(Optional.of(request));
        var verdict = new CheckVerdict();
        when(verdicts.findByCheckRequestId(12L)).thenReturn(Optional.of(verdict));
        var batch = new Batch(List.of(new Change(UUID.randomUUID(),Group.MESSAGE,"12",now,true,null,null)));
        assertNull(service.push(7L,batch).items().getFirst().result());
        verify(verdicts).delete(verdict);
        verify(iocs).deleteByCheckRequestId(12L);
        assertEquals("original",request.getRawInput());
        assertEquals("DELETED",request.getStatus());
        request.setUser(User.builder().id(8L).build());
        assertThrows(BadRequestException.class, () -> service.push(7L,batch));
    }

    @Test void shorterTtlErasesOnlyAnalysis() {
        var key = UUID.randomUUID();
        var record = AudioRecording.builder().userId(7L).clientRecordingId("mobile-test")
            .storageKey("file").transcript("source").verdict("SCAM").summary("summary").build();
        when(audio.findLockedById(key)).thenReturn(Optional.of(record));
        var row = new ProtectionEntry();
        row.setOwnerId(7L);
        row.setKind(Group.CALL);
        row.setItemKey(key.toString());
        row.setOccurredAt(now-Duration.ofDays(8).toMillis());
        when(rows.findByOwnerIdAndExpiresAtIsNotNull(7L)).thenReturn(List.of(row));
        for (String days : List.of("30","7","1")) {
            service.push(7L,new Batch(List.of(new Change(UUID.randomUUID(),Group.TTL,"days",now,false,days,null))));
            if ("30".equals(days)) assertFalse(row.isDeleted());
            else break;
        }
        assertTrue(row.isDeleted());
        assertNull(record.getVerdict());
        assertNull(record.getSummary());
        assertEquals("source",record.getTranscript());
        assertEquals("file",record.getStorageKey());
    }

    @Test void validatesClockAndRetention() {
        for (String days : List.of("0","31")) assertThrows(BadRequestException.class, () ->
            ProtectionServiceImpl.validate(new Change(UUID.randomUUID(),Group.TTL,"days",now,false,days,null),now));
        for (String days : List.of("1","30"))
            ProtectionServiceImpl.validate(new Change(UUID.randomUUID(),Group.TTL,"days",now,false,days,null),now);
        assertThrows(BadRequestException.class, () -> ProtectionServiceImpl.validate(
            new Change(UUID.randomUUID(),Group.WATCH,"ABC",now+300001,false,null,null),now));
    }

    @Test void validatesNewSettingsKeys() {
        for (String key : List.of("callAutoBlock","smsAutoUnwatch")) {
            for (String v : List.of("0","1"))
                ProtectionServiceImpl.validate(new Change(UUID.randomUUID(),Group.SETTINGS,key,now,false,v,null),now);
            assertThrows(BadRequestException.class, () -> ProtectionServiceImpl.validate(
                new Change(UUID.randomUUID(),Group.SETTINGS,key,now,false,"2",null),now));
            assertThrows(BadRequestException.class, () -> ProtectionServiceImpl.validate(
                new Change(UUID.randomUUID(),Group.SETTINGS,key,now,true,null,null),now));
        }
        for (String v : List.of("0","60","240","480","1440"))
            ProtectionServiceImpl.validate(new Change(UUID.randomUUID(),Group.SETTINGS,"smsNotifyInterval",now,false,v,null),now);
        for (String v : List.of("","30","120","9999"))
            assertThrows(BadRequestException.class, () -> ProtectionServiceImpl.validate(
                new Change(UUID.randomUUID(),Group.SETTINGS,"smsNotifyInterval",now,false,v,null),now));
    }
}
