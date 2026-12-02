package com.hotel.room.spring.dto;

import com.hotel.room.domain.model.Room;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RoomResponse(String id, String number, String type, BigDecimal dailyRate, int capacity,
                           String status, List<BookingResponse> bookings) {

    public record BookingResponse(String reservationId, LocalDate checkIn, LocalDate checkOut) {}

    public static RoomResponse from(Room r) {
        return new RoomResponse(r.getId(), r.getNumber(), r.getType().name(), r.getDailyRate(),
                r.getCapacity(), r.getStatus().name(),
                r.getBookings().stream()
                        .map(b -> new BookingResponse(b.reservationId(), b.checkIn(), b.checkOut()))
                        .toList());
    }
}
