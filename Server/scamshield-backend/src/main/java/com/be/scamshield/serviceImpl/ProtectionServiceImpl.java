package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.ProtectionSync.*;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IProtectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional
public class ProtectionServiceImpl implements IProtectionService {
    private final ProtectionRepository entries;
    private final ProtectionReceiptRepository receipts;
    private final UserRepository users;
    private final AudioRecordingRepository audio;
    private final CheckRequestRepository checks;
    private final CheckVerdictRepository verdicts;
    private final ExtractedIocRepository indicators;

    // Serialize revision allocation and operation claims per owner, including expiry.
    private void lock(Long owner) {
        users.findByIdForUpdate(owner).orElseThrow(() -> new UnauthorizedException("Vui lòng đăng nhập"));
    }

    @Override
    public ChangesPage pull(Long owner, Group group, long cursor, int limit) {
        if (cursor < 0 || limit < 1 || limit > 100) throw invalid();
        expire(owner);
        var rows = entries.findByOwnerIdAndKindAndRevisionGreaterThanOrderByRevision(
                owner, group, cursor, PageRequest.of(0, limit + 1));
        var items = rows.stream().limit(limit).map(this::item).toList();
        long preceding = cursor == 0 ? 0 : entries.countByOwnerIdAndKindAndRevisionLessThanEqual(owner, group, cursor);
        boolean more = rows.size() > limit;
        long total = more ? entries.countByOwnerIdAndKind(owner, group) : preceding + items.size();
        return new ChangesPage(items, items.isEmpty() ? cursor : items.getLast().revision(),
                limit, preceding, total, more);
    }

    @Override
    public Feed push(Long owner, Batch batch) {
        expire(owner);
        long now = System.currentTimeMillis();
        List<ProtectionEntry> saved = new ArrayList<>();
        for (Change change : batch.changes()) {
            String digest = digest(change);
            var receipt = receipts.findByOwnerIdAndOperationId(owner, change.operationId());
            var previous = entries.findByOwnerIdAndKindAndItemKey(owner, change.group(), change.key());
            if (receipt.isPresent()) {
                if (!receipt.get().getDigest().equals(digest)) throw new ProtectionConflictException();
                saved.add(previous.orElseThrow());
                continue;
            }
            validate(change, now);
            var row = previous.orElseGet(ProtectionEntry::new);
            boolean history = change.group() == Group.CALL || change.group() == Group.MESSAGE;
            if (previous.isEmpty() || wins(change, row)) {
                // A completed analysis has an immutable ID. Never re-create a deleted result.
                if (!history || previous.isEmpty() || (!row.isDeleted() && change.deleted())) {
                    row.setOwnerId(owner);
                    row.setKind(change.group());
                    row.setItemKey(change.key());
                    row.setItemValue(change.deleted() ? null : change.value());
                    row.setChangedAt(change.changedAt());
                    row.setOperationId(change.operationId());
                    row.setDeleted(change.deleted());
                    row.setRevision(entries.latest(owner) + 1);
                    if (history) {
                        if (source(row, change.deleted()) == null && !change.deleted()) throw invalid();
                        if (change.deleted()) {
                            row.setOccurredAt(null);
                            row.setExpiresAt(null);
                        } else {
                            row.setOccurredAt(change.occurredAt());
                            schedule(row, ttl(owner), now);
                        }
                    }
                    entries.saveAndFlush(row);
                    if (change.group() == Group.TTL) {
                        for (var record : entries.findByOwnerIdAndExpiresAtIsNotNull(owner)) {
                            schedule(record, Integer.parseInt(change.value()), now);
                        }
                    }
                }
            }
            receipts.save(new ProtectionReceipt(owner, change.operationId(), digest));
            saved.add(row);
        }
        return new Feed(now, 0, false, saved.stream().map(this::item).toList());
    }

    static boolean wins(Change change, ProtectionEntry row) {
        return change.changedAt() > row.getChangedAt() ||
                (change.changedAt() == row.getChangedAt() &&
                 change.operationId().toString().compareTo(row.getOperationId().toString()) > 0);
    }

    private int ttl(Long owner) {
        return entries.findByOwnerIdAndKindAndItemKey(owner, Group.TTL, "days")
                .map(r -> Integer.parseInt(r.getItemValue())).orElse(10);
    }

    private void schedule(ProtectionEntry row, int days, long now) {
        row.setExpiresAt(row.getOccurredAt() + Duration.ofDays(days).toMillis());
        if (row.getExpiresAt() <= now) remove(row, now);
    }

    @Override
    public void expire(Long owner) {
        lock(owner);
        long now = System.currentTimeMillis();
        for (var row : entries.findByOwnerIdAndExpiresAtLessThanEqual(owner, now)) remove(row, now);
    }

    @Override
    public void removeSyncedMessages(Long owner, List<Long> checkIds) {
        lock(owner);
        var keys = checkIds.stream().map(String::valueOf).toList();
        long now = System.currentTimeMillis();
        for (var row : entries.findByOwnerIdAndKindAndItemKeyInAndDeletedFalse(owner, Group.MESSAGE, keys)) {
            remove(row, now);
        }
    }

    private void remove(ProtectionEntry row, long now) {
        source(row, true);
        row.setDeleted(true);
        row.setExpiresAt(null);
        row.setOccurredAt(null);
        row.setItemValue(null);
        row.setChangedAt(now);
        row.setOperationId(UUID.randomUUID());
        row.setRevision(entries.latest(row.getOwnerId()) + 1);
        entries.saveAndFlush(row);
    }

    private Item item(ProtectionEntry row) {
        Result result = row.isDeleted() ? null : source(row, false);
        return new Item(new Change(row.getOperationId(), row.getKind(), row.getItemKey(),
                row.getChangedAt(), row.isDeleted(), row.getItemValue(), row.getOccurredAt()), row.getRevision(), result);
    }

    // Read only structured, server-owned verdict fields. Raw inputs never enter the feed.
    private Result source(ProtectionEntry row, boolean erase) {
        if (row.getKind() == Group.CALL) {
            var rec = audio.findLockedById(UUID.fromString(row.getItemKey())).orElse(null);
            if (rec == null) return null;
            if (!row.getOwnerId().equals(rec.getUserId()) || rec.getClientRecordingId() == null || !rec.getClientRecordingId().startsWith("mobile-")) throw invalid();
            if (erase) {
                rec.setResultErased(true);
                rec.setVerdict(null);
                rec.setRiskScore(null);
                rec.setScamType(null);
                rec.setTierExecuted(null);
                rec.setSummary(null);
                rec.setEvidenceJson(null);
                rec.setAiDetailsJson(null);
                rec.setAiLatencyMs(null);
                return null;
            }
            return rec.getVerdict() == null ? null : new Result(rec.getVerdict(), rec.getRiskScore(),
                    rec.getScamType(), rec.getCallDirection(), rec.getDurationSeconds());
        }
        if (row.getKind() != Group.MESSAGE) return null;
        var request = checks.findForUpdate(Long.valueOf(row.getItemKey())).orElse(null);
        if (request == null) return null;
        if (request.getUser() == null || !row.getOwnerId().equals(request.getUser().getId()) ||
                !Boolean.TRUE.equals(request.getMobileAnalysis()) || !"MESSAGE".equals(request.getInputType())) throw invalid();
        var verdict = verdicts.findByCheckRequestId(request.getId());
        if (erase) {
            request.setStatus("DELETED");
            verdict.ifPresent(verdicts::delete);
            indicators.deleteByCheckRequestId(request.getId());
            return null;
        }
        if ("DELETED".equals(request.getStatus())) return null;
        return verdict.map(v -> new Result(v.getVerdict(),
                v.getRiskScore() == null ? null : v.getRiskScore().doubleValue(),
                v.getPrimaryCategory() == null ? null : v.getPrimaryCategory().getCode(), null, null)).orElse(null);
    }

    static void validate(Change c, long now) {
        if (c.changedAt() > now + 300000 || (c.deleted() && c.value() != null)) throw invalid();
        String value = Objects.toString(c.value(), "");
        boolean valid = switch (c.group()) {
            case BLOCK -> c.key().matches("[+]?[0-9]{1,32}") && value.isEmpty();
            case WATCH -> c.key().length() <= 40 && value.isEmpty();
            case SETTINGS -> !c.deleted() && (
                    (Set.of("calls","sms","zalo","callAutoBlock","smsAutoUnwatch").contains(c.key())
                        && Set.of("0","1").contains(value))
                    || ("smsNotifyInterval".equals(c.key())
                        && Set.of("0","60","240","480","1440").contains(value))
            );
            case TTL -> !c.deleted() && c.key().equals("days") && value.matches("[1-9]|[12][0-9]|30");
            case CALL -> c.key().matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
            case MESSAGE -> c.key().matches("[1-9][0-9]{0,17}") &&
                    (c.deleted() || value.matches("(SMS|ZALO):.+"));
        };
        if (!valid || ((c.group() == Group.CALL || c.group() == Group.MESSAGE) && !c.deleted()
                && (c.occurredAt() == null || c.occurredAt() <= 0 || c.occurredAt() > now + 300000))) throw invalid();
    }

    private static BadRequestException invalid() {
        return new BadRequestException("Dữ liệu đồng bộ không hợp lệ.");
    }

    private String digest(Change c) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(c.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
