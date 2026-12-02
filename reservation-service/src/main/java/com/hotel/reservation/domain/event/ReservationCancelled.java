package com.hotel.reservation.domain.event;

public record ReservationCancelled(String reservationId, String roomId) {}
