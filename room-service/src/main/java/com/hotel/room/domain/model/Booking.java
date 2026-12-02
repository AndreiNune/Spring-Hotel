package com.hotel.room.domain.model;

import java.time.LocalDate;

/** Periodo em que o quarto esta reservado por uma reserva. */
public record Booking(String reservationId, LocalDate checkIn, LocalDate checkOut) {}
