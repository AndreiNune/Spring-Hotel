package com.hotel.room.domain.event;

public record ReservationCheckedOut(String reservationId, String roomId) {}
