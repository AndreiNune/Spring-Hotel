package com.hotel.auth.domain.service;

import com.hotel.auth.domain.exception.BusinessException;
import com.hotel.auth.domain.exception.InvalidCredentialsException;
import com.hotel.auth.domain.exception.InvalidRequestException;
import com.hotel.auth.domain.model.AuthResult;
import com.hotel.auth.domain.model.Role;
import com.hotel.auth.domain.model.User;
import com.hotel.auth.domain.port.PasswordHasher;
import com.hotel.auth.domain.port.TokenProvider;
import com.hotel.auth.domain.repository.UserRepository;

import java.util.List;

/** Regras de negocio de autenticacao. Sem dependencia de Spring. */
public class AuthService {

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final TokenProvider tokens;

    public AuthService(UserRepository users, PasswordHasher hasher, TokenProvider tokens) {
        this.users = users;
        this.hasher = hasher;
        this.tokens = tokens;
    }

    /** Auto-cadastro: sempre cria HOSPEDE. */
    public User register(String name, String email, String password) {
        return create(name, email, password, Role.HOSPEDE);
    }

    /** Usado pelo ADMIN para criar outros administradores/recepcionistas. */
    public User createUser(String name, String email, String password, Role role) {
        return create(name, email, password, role);
    }

    public AuthResult login(String email, String password) {
        User user = users.findByEmail(normalize(email)).orElseThrow(InvalidCredentialsException::new);
        if (!hasher.matches(password, user.getPasswordHash())) throw new InvalidCredentialsException();
        return new AuthResult(tokens.generate(user), user.getId(), user.getName(), user.getRole());
    }

    public User getById(String id) {
        return users.findById(id).orElseThrow(InvalidCredentialsException::new);
    }

    public List<User> listUsers() {
        return users.findAll();
    }

    /** Garante que exista o administrador inicial. */
    public void ensureAdmin(String name, String email, String password) {
        if (!users.existsByEmail(normalize(email))) {
            create(name, email, password, Role.ADMIN);
        }
    }

    private User create(String name, String email, String password, Role role) {
        if (name == null || name.isBlank()) throw new InvalidRequestException("Nome obrigatorio");
        if (email == null || !email.contains("@")) throw new InvalidRequestException("E-mail invalido");
        if (password == null || password.length() < 6)
            throw new InvalidRequestException("A senha deve ter pelo menos 6 caracteres");

        String normalized = normalize(email);
        if (users.existsByEmail(normalized)) throw new BusinessException("E-mail ja cadastrado");

        return users.save(new User(name.trim(), normalized, hasher.hash(password), role));
    }

    private String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }
}
