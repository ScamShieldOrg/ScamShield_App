package com.be.scamshield.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;

public final class ProtectionSync {
    private ProtectionSync() {}

    public enum Group { BLOCK, WATCH, SETTINGS, TTL, CALL, MESSAGE }

    public record Change(
        @NotNull(message="Thiếu mã thao tác") UUID operationId,
        @NotNull(message="Thiếu nhóm") Group group,
        @NotBlank(message="Thiếu khóa") @Size(max=128,message="Khóa quá dài") String key,
        @Positive(message="Thời điểm không hợp lệ") long changedAt,
        boolean deleted,
        @Size(max=160,message="Giá trị quá dài") String value,
        Long occurredAt
    ) {}

    public record Batch(@NotEmpty(message="Thiếu thay đổi") @Size(max=100,message="Tối đa 100 thay đổi")
                        List<@NotNull(message="Thiếu thao tác") @Valid Change> changes) {}

    public record Result(String verdict, Double riskScore, String scamType, String direction, Integer duration) {}
    public record Item(Change change, long revision, Result result) {}
    public static final class ChangesPage extends PaginatedResponse<Item> {
        private final long serverTime;
        private final long cursor;

        public ChangesPage(List<Item> items, long cursor, int limit, long preceding, long total, boolean more) {
            super(items, (int) (preceding / limit), total, (int) Math.ceil((double) total / limit),
                    limit, more, preceding > 0);
            this.serverTime = System.currentTimeMillis();
            this.cursor = cursor;
        }

        @Override
        @JsonProperty("items")
        public List<Item> getData() { return super.getData(); }
        public long getServerTime() { return serverTime; }
        public long getCursor() { return cursor; }
        public boolean isHasMore() { return isHasNext(); }
    }

    public record Feed(long serverTime, long cursor, boolean hasMore, List<Item> items) {}
}
