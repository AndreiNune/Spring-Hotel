package com.hotel.room.spring.persistence;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class BookingDocument {
    private String reservationId;
    private LocalDate checkIn;
    private LocalDate checkOut;
}
