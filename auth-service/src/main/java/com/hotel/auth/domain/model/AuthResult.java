package com.hotel.auth.domain.model;

public record AuthResult(String token, String userId, String name, Role role) {}
