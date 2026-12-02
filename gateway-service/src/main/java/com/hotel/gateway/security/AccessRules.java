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
        return HttpMethod.POST.equals(method)
                && (path.equals("/auth/login") || path.equals("/auth/register"));
    }

    public static Set<String> rolesFor(HttpMethod method, String path) {
        if (path.startsWith("/auth/users")) return ADMIN;

        if (path.startsWith("/rooms")) {
            return HttpMethod.GET.equals(method) ? ANY_AUTHENTICATED : ADMIN; // editar quartos: so ADMIN
        }

        if (path.startsWith("/reservations")) {
            boolean staffOnly = path.endsWith("/check-in") || path.endsWith("/check-out") || path.contains("/guests");
            return staffOnly ? STAFF : ANY_AUTHENTICATED;
        }

        return ADMIN; // relatorios e qualquer outra rota: so ADMIN
    }
}
