package com.hotel.room.domain.event;

import java.time.LocalDate;

public record ReservationRequested(String reservationId, String roomId, LocalDate checkIn, LocalDate checkOut) {}
