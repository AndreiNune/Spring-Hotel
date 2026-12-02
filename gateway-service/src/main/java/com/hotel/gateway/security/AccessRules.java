package com.hotel.gateway.security;

import org.springframework.http.HttpMethod;

import java.util.Set;

/** Quem pode chamar o que. Conjunto vazio = qualquer usuario autenticado. */
public final class AccessRules {

    public static final Set<String> ANY_AUTHENTICATED = Set.of();
    private static final Set<String> ADMIN = Set.of("ADMIN");
    private static final Set<String> STAFF = Set.of("ADMIN", "RECEPCIONISTA");

    private AccessRules() {}

    public static boolean isPublic(HttpMethod method, String path) {
        if (HttpMethod.OPTIONS.equals(method)) return true; // preflight CORS
        if (path.startsWith("/fallback/")) return true; // resposta do circuit breaker
        if (HttpMethod.GET.equals(method) && (path.equals("/actuator/health")
                || path.startsWith("/actuator/health/"))) {
            return true;
        }
        if (!HttpMethod.POST.equals(method)) return false;
        return path.equals("/auth/login")
                || path.equals("/auth/register")
                || path.equals("/auth/logout");
    }

    public static Set<String> rolesFor(HttpMethod method, String path) {
        if (path.startsWith("/auth/users")) return ADMIN;
        if (path.equals("/auth/me")) return ANY_AUTHENTICATED;

        if (path.startsWith("/rooms")) {
            return HttpMethod.GET.equals(method) ? ANY_AUTHENTICATED : ADMIN; // editar quartos: so ADMIN
        }

        if (path.startsWith("/reservations")) {
            // check-in/check-out e a gestao de acompanhantes sao exclusivos da equipe
            boolean guestsRoute = path.matches("^/reservations/[^/]+/guests(/.*)?$");
            boolean staffOnly = guestsRoute
                    || path.endsWith("/check-in")
                    || path.endsWith("/check-out");
            return staffOnly ? STAFF : ANY_AUTHENTICATED;
        }

        return ADMIN; // relatorios e qualquer outra rota: so ADMIN
    }
}
