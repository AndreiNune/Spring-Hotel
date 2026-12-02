package com.hotel.gateway.filter;

import com.hotel.gateway.security.AccessRules;
import com.hotel.gateway.security.JwtService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpCookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.Set;

@Component
public class JwtAuthFilter implements GlobalFilter, Ordered {

    private final JwtService jwt;
    private final String cookieName;

    public JwtAuthFilter(JwtService jwt,
                         @Value("${app.auth.cookie-name:hotel_auth}") String cookieName) {
        this.jwt = jwt;
        this.cookieName = cookieName;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();
        HttpMethod method = request.getMethod();

        // Nunca confiar em headers X-User-* enviados pelo cliente
        ServerHttpRequest.Builder builder = request.mutate().headers(h -> {
            h.remove("X-User-Id");
            h.remove("X-User-Role");
        });

        if (AccessRules.isPublic(method, path)) {
            return chain.filter(exchange.mutate().request(builder.build()).build());
        }

        String token = resolveToken(request);
        if (token == null || token.isBlank()) {
            return reject(exchange, HttpStatus.UNAUTHORIZED);
        }

        Claims claims;
        try {
            claims = jwt.parse(token);
        } catch (JwtException | IllegalArgumentException e) {
            return reject(exchange, HttpStatus.UNAUTHORIZED);
        }

        String role = claims.get("role", String.class);
        Set<String> allowed = AccessRules.rolesFor(method, path);
        if (!allowed.isEmpty() && !allowed.contains(role)) {
            return reject(exchange, HttpStatus.FORBIDDEN);
        }

        builder.header("X-User-Id", claims.getSubject()).header("X-User-Role", role);
        return chain.filter(exchange.mutate().request(builder.build()).build());
    }

    /**
     * Bearer continua suportado (CLI, apps e fallback para browsers que
     * bloqueiam cookie de terceiro). No navegador o cookie HttpOnly tem
     * precedencia quando nao ha Authorization explicito.
     */
    private String resolveToken(ServerHttpRequest request) {
        String header = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            return header.substring(7);
        }
        HttpCookie cookie = request.getCookies().getFirst(cookieName);
        return cookie == null ? null : cookie.getValue();
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status) {
        exchange.getResponse().setStatusCode(status);
        return exchange.getResponse().setComplete();
    }

    @Override
    public int getOrder() { return -1; }
}
