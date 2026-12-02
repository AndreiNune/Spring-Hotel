package com.hotel.reservation.spring.dto;

import com.hotel.reservation.domain.model.Reservation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record ReservationResponse(String id, String userId, String roomId, LocalDate checkIn, LocalDate checkOut,
                                  BigDecimal totalValue, Integer roomCapacity, String status, String rejectionReason,
                                  List<GuestResponse> guests) {

    public record GuestResponse(String id, String name, String document) {}

    public static ReservationResponse from(Reservation r) {
        return new ReservationResponse(r.getId(), r.getUserId(), r.getRoomId(), r.getCheckIn(), r.getCheckOut(),
                r.getTotalValue(), r.getRoomCapacity(), r.getStatus().name(), r.getRejectionReason(),
                r.getGuests().stream().map(g -> new GuestResponse(g.id(), g.name(), g.document())).toList());
    }
}
