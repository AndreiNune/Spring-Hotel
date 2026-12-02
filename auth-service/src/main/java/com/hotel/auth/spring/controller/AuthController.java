package com.hotel.auth.spring.controller;

import com.hotel.auth.domain.model.AuthResult;
import com.hotel.auth.domain.service.AuthService;
import com.hotel.auth.spring.dto.*;
import com.hotel.auth.spring.security.AuthCookieFactory;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService service;
    private final AuthCookieFactory cookies;

    /** Publico. Cria um HOSPEDE. */
    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest req) {
        return UserResponse.from(service.register(req.name(), req.email(), req.password()));
    }

    /**
     * Publico. Alem do JSON com o token (fallback Bearer), grava um cookie
     * HttpOnly para o navegador enviar a sessao automaticamente.
     */
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest req) {
        AuthResult result = service.login(req.email(), req.password());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.create(result.token()).toString())
                .body(LoginResponse.from(result));
    }

    /** Publico: mesmo com o JWT expirado o navegador precisa conseguir limpar o cookie. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout() {
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookies.clear().toString())
                .build();
    }

    /** Usuario da sessao. O gateway valida o JWT (cookie ou Bearer) e injeta X-User-Id. */
    @GetMapping("/me")
    public UserResponse me(@RequestHeader("X-User-Id") String userId) {
        return UserResponse.from(service.getById(userId));
    }

    /** Somente ADMIN (regra aplicada no gateway). */
    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createUser(@Valid @RequestBody CreateUserRequest req) {
        return UserResponse.from(service.createUser(req.name(), req.email(), req.password(), req.role()));
    }

    /** Somente ADMIN (regra aplicada no gateway). */
    @GetMapping("/users")
    public List<UserResponse> listUsers() {
        return service.listUsers().stream().map(UserResponse::from).toList();
    }
}
