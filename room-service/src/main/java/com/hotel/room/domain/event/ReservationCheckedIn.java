package com.hotel.room.domain.event;

public record ReservationCheckedIn(String reservationId, String roomId) {}
