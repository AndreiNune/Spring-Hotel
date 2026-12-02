package com.hotel.room.domain.event;

import java.math.BigDecimal;

/** Resposta do quarto a um pedido de reserva. */
public record RoomResult(String reservationId, boolean reserved, BigDecimal totalValue, Integer capacity) {
    public static RoomResult rejected(String reservationId) {
        return new RoomResult(reservationId, false, null, null);
    }
}
