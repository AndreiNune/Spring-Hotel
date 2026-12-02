package com.hotel.reservation.domain.event;

import java.math.BigDecimal;

/** Resposta do room-service. `reason` vem preenchido quando a reserva e recusada. */
public record RoomResult(String reservationId, boolean reserved, BigDecimal totalValue, Integer capacity,
                         String reason) {}
