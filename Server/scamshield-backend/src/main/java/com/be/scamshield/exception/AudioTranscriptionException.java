package com.be.scamshield.exception;

public class AudioTranscriptionException extends RuntimeException {
    public AudioTranscriptionException(String message, Throwable cause) {
        super(message, cause);
    }

    public AudioTranscriptionException(String message) {
        super(message);
    }
}
