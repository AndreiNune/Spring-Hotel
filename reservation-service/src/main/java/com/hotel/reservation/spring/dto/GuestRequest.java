package com.hotel.reservation.spring.dto;

import jakarta.validation.constraints.NotBlank;

public record GuestRequest(@NotBlank String name, @NotBlank String document) {}
