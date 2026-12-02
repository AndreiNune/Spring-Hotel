package com.hotel.reservation.domain.event;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ReservationConfirmed(String reservationId, String userId, String roomId,
                                   BigDecimal totalValue, LocalDate checkIn, LocalDate checkOut) {}
