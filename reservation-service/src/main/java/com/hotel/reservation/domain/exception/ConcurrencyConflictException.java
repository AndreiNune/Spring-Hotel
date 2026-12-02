package com.hotel.reservation.domain.exception;

/** Lancada quando o save falha porque outro processo alterou a mesma reserva (lock otimista). */
public class ConcurrencyConflictException extends RuntimeException {
    public ConcurrencyConflictException(String message, Throwable cause) { super(message, cause); }
}
