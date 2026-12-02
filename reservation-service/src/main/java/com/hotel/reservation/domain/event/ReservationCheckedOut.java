package com.hotel.reservation.domain.event;

public record ReservationCheckedOut(String reservationId, String roomId) {}
