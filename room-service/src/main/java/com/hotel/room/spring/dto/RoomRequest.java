package com.hotel.room.spring.dto;

import com.hotel.room.domain.model.RoomData;
import com.hotel.room.domain.model.RoomStatus;
import com.hotel.room.domain.model.RoomType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public record RoomRequest(
        @NotBlank String number,
        @NotNull RoomType type,
        @NotNull @Positive BigDecimal dailyRate,
        @NotNull @Positive Integer capacity,
        RoomStatus status) {

    public RoomData toData() {
        return new RoomData(number, type, dailyRate, capacity, status);
    }
}
