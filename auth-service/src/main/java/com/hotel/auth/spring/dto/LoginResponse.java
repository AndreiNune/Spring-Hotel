package com.hotel.auth.spring.dto;

import com.hotel.auth.domain.model.AuthResult;

public record LoginResponse(String token, String userId, String name, String role) {
    public static LoginResponse from(AuthResult r) {
        return new LoginResponse(r.token(), r.userId(), r.name(), r.role().name());
    }
}
