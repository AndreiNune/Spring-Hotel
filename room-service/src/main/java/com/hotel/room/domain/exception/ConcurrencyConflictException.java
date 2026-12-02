package com.hotel.room.domain.exception;

/** Lancada quando o save falha porque outro processo alterou o mesmo registro (lock otimista). */
public class ConcurrencyConflictException extends RuntimeException {
    public ConcurrencyConflictException(String message, Throwable cause) { super(message, cause); }
}
