package com.hotel.auth.domain.model;

import lombok.Getter;

@Getter
public class User {
    private final String id;
    private final String name;
    private final String email;
    private final String passwordHash;
    private final Role role;

    /** Usuario novo (ainda sem id). */
    public User(String name, String email, String passwordHash, Role role) {
        this(null, name, email, passwordHash, role);
    }

    /** Usado para reconstruir o usuario vindo do banco. */
    public User(String id, String name, String email, String passwordHash, Role role) {
        this.id = id;
        this.name = name;
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
    }
}
