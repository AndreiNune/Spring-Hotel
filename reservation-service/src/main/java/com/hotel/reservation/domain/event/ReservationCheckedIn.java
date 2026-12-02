package com.hotel.reservation.domain.event;

public record ReservationCheckedIn(String reservationId, String roomId) {}
