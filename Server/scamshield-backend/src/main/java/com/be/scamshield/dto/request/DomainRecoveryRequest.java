package com.be.scamshield.dto.request;

import jakarta.validation.constraints.*;

public record DomainRecoveryRequest(
        @NotBlank(message = "Cần nhập mã số thuế") @Pattern(regexp = "[0-9]{10}([0-9]{3})?", message = "Mã số thuế không hợp lệ") String taxCode,
        @NotBlank(message = "Cần nhập số điện thoại đã đăng ký") @Size(max = 30, message = "Số điện thoại quá dài") String phoneNumber,
        @Size(max = 8192, message = "Mã reCAPTCHA quá dài") String recaptchaToken,
        @Pattern(regexp = "[0-9]{6}", message = "OTP phải gồm 6 chữ số") String otp) { }
