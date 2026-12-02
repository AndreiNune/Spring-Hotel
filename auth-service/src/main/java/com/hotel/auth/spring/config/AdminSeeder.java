package com.hotel.auth.spring.config;

import com.hotel.auth.domain.service.AuthService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/** Cria o administrador inicial (configurado em application.yml) se ainda nao existir. */
@Slf4j
@Component
public class AdminSeeder implements CommandLineRunner {

    private final AuthService authService;
    private final String name;
    private final String email;
    private final String password;

    public AdminSeeder(AuthService authService,
                       @Value("${app.admin.name}") String name,
                       @Value("${app.admin.email}") String email,
                       @Value("${app.admin.password}") String password) {
        this.authService = authService;
        this.name = name;
        this.email = email;
        this.password = password;
    }

    @Override
    public void run(String... args) {
        authService.ensureAdmin(name, email, password);
        log.info("Administrador garantido: {}", email);
    }
}
