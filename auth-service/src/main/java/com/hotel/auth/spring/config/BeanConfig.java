package com.hotel.auth.spring.config;

import com.hotel.auth.domain.port.PasswordHasher;
import com.hotel.auth.domain.port.TokenProvider;
import com.hotel.auth.domain.repository.UserRepository;
import com.hotel.auth.domain.service.AuthService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Liga o dominio (Java puro) ao Spring. */
@Configuration
public class BeanConfig {

    @Bean
    AuthService authService(UserRepository users, PasswordHasher hasher, TokenProvider tokens) {
        return new AuthService(users, hasher, tokens);
    }
}
