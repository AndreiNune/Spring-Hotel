package com.hotel.auth.spring.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Cookie de sessao para o navegador.
 *
 * Em producao (Vercel + Render) use Secure=true e SameSite=None. O frontend
 * tambem guarda o token devolvido no login e o envia como Bearer: isso e o
 * fallback para navegadores que bloqueiam cookies de terceiro.
 */
@Component
public class AuthCookieFactory {

    private final String name;
    private final boolean secure;
    private final String sameSite;
    private final String domain;
    private final long expirationMinutes;

    public AuthCookieFactory(
            @Value("${app.auth.cookie-name:hotel_auth}") String name,
            @Value("${app.auth.cookie-secure:false}") boolean secure,
            @Value("${app.auth.cookie-same-site:Lax}") String sameSite,
            @Value("${app.auth.cookie-domain:}") String domain,
            @Value("${jwt.expiration-minutes:120}") long expirationMinutes) {
        this.name = name;
        this.secure = secure;
        this.sameSite = sameSite;
        this.domain = domain;
        this.expirationMinutes = expirationMinutes;
    }

    public ResponseCookie create(String token) {
        return build(token, Duration.ofMinutes(expirationMinutes));
    }

    public ResponseCookie clear() {
        return build("", Duration.ZERO);
    }

    private ResponseCookie build(String value, Duration maxAge) {
        ResponseCookie.ResponseCookieBuilder cookie = ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite(sameSite)
                .path("/")
                .maxAge(maxAge);
        if (domain != null && !domain.isBlank()) {
            cookie.domain(domain.trim());
        }
        return cookie.build();
    }
}
