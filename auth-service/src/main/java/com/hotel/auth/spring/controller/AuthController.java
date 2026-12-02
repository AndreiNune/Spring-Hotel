package com.hotel.auth.spring.controller;

import com.hotel.auth.domain.service.AuthService;
import com.hotel.auth.spring.dto.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService service;

    /** Publico. Cria um HOSPEDE. */
    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse register(@Valid @RequestBody RegisterRequest req) {
        return UserResponse.from(service.register(req.name(), req.email(), req.password()));
    }

    /** Publico. Serve para hospede, recepcionista e administrador. */
    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest req) {
        return LoginResponse.from(service.login(req.email(), req.password()));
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
