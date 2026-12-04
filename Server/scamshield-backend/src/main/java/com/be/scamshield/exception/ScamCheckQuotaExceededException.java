package com.be.scamshield.exception;

import com.be.scamshield.dto.response.UserScamCheckQuotaResponse;
import lombok.Getter;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Getter
public class ScamCheckQuotaExceededException extends ResponseStatusException {
    private final UserScamCheckQuotaResponse quota;

    public ScamCheckQuotaExceededException(UserScamCheckQuotaResponse quota) {
        super(HttpStatus.TOO_MANY_REQUESTS,
                "Bạn đã sử dụng hết lượt kiểm tra trong ngày. Hạn mức đặt lại lúc 00:00 giờ Việt Nam.");
        this.quota = quota;
    }
}
