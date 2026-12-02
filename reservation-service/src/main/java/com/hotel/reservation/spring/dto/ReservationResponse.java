package com.hotel.reservation.spring.dto;

import com.hotel.reservation.domain.model.Reservation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record ReservationResponse(String id, String userId, String roomId, LocalDate checkIn, LocalDate checkOut,
                                  BigDecimal totalValue, Integer roomCapacity, String status, String rejectionReason,
                                  List<GuestResponse> guests) {

    public record GuestResponse(String id, String name, String document) {}

    public static ReservationResponse from(Reservation r) {
        return from(r, false);
    }

    /** maskDocuments = true para quem nao e da equipe (LGPD: documento mascarado na listagem). */
    public static ReservationResponse from(Reservation r, boolean maskDocuments) {
        return new ReservationResponse(r.getId(), r.getUserId(), r.getRoomId(), r.getCheckIn(), r.getCheckOut(),
                r.getTotalValue(), r.getRoomCapacity(), r.getStatus().name(), r.getRejectionReason(),
                r.getGuests().stream()
                        .map(g -> new GuestResponse(g.id(), g.name(),
                                maskDocuments ? mask(g.document()) : g.document()))
                        .toList());
    }

    /**
     * Mantem apenas os dois ultimos caracteres alfanumericos e preserva a pontuacao.
     * 123.456.789-00 -> ***.***.***-00 | AB123456 -> ******56
     */
    static String mask(String document) {
        if (document == null || document.isBlank()) return document;

        String value = document.trim();
        long alphanumerics = value.chars().filter(Character::isLetterOrDigit).count();
        long toMask = Math.max(alphanumerics - 2, 0);

        StringBuilder masked = new StringBuilder(value.length());
        long maskedSoFar = 0;
        for (char character : value.toCharArray()) {
            if (Character.isLetterOrDigit(character) && maskedSoFar < toMask) {
                masked.append('*');
                maskedSoFar++;
            } else {
                masked.append(character);
            }
        }
        return masked.toString();
    }
}
