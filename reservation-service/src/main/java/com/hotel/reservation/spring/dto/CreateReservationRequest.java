package com.hotel.reservation.spring.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record CreateReservationRequest(
        @NotBlank String roomId,
        @NotNull LocalDate checkIn,
        @NotNull LocalDate checkOut) {}
