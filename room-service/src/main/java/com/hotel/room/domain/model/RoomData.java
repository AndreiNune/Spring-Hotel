package com.hotel.room.domain.model;

import java.math.BigDecimal;

/** Dados editaveis de um quarto (usado por criar/editar). status pode ser null. */
public record RoomData(String number, RoomType type, BigDecimal dailyRate, int capacity, RoomStatus status) {}
