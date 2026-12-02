package com.hotel.reservation.domain.model;

/** Quem esta chamando (vem dos headers que o gateway coloca apos validar o JWT). */
public record Requester(String userId, String role) {
    public boolean isStaff() {
        return "ADMIN".equals(role) || "RECEPCIONISTA".equals(role);
    }
}
