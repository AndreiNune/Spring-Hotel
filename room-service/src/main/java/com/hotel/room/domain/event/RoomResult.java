package com.hotel.room.domain.event;

import java.math.BigDecimal;

/** Resposta do quarto a um pedido de reserva. `reason` explica a recusa. */
public record RoomResult(String reservationId, boolean reserved, BigDecimal totalValue, Integer capacity,
                         String reason) {

    public static RoomResult accepted(String reservationId, BigDecimal totalValue, Integer capacity) {
        return new RoomResult(reservationId, true, totalValue, capacity, null);
    }

    public static RoomResult rejected(String reservationId, String reason) {
        return new RoomResult(reservationId, false, null, null, reason);
    }
}
