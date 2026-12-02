package com.hotel.auth.domain.exception;

public class InvalidCredentialsException extends RuntimeException {
    public InvalidCredentialsException() { super("E-mail ou senha invalidos"); }
}
