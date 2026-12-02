package com.hotel.room.domain.event;

public record ReservationCancelled(String reservationId, String roomId) {}
