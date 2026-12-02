package com.hotel.reservation.domain.event;

import java.math.BigDecimal;

public record RoomResult(String reservationId, boolean reserved, BigDecimal totalValue, Integer capacity) {}
