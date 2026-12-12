package com.be.scamshield.exception;

public class AudioPayloadTooLargeException extends RuntimeException {
    public AudioPayloadTooLargeException(String message) {
        super(message);
    }
}
