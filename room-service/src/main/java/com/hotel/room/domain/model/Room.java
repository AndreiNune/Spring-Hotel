package com.hotel.room.domain.model;

import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Quarto + periodos reservados. Os periodos ficam DENTRO do mesmo documento do quarto,
 * assim um unico save (com @Version na camada de persistencia) e atomico.
 */
@Getter
public class Room {

    private final String id;
    private final Long version;          // controle do lock otimista
    private String number;
    private RoomType type;
    private BigDecimal dailyRate;
    private int capacity;
    private RoomStatus status;
    private final List<Booking> bookings;

    /** Quarto novo. */
    public Room(String number, RoomType type, BigDecimal dailyRate, int capacity) {
        this(null, null, number, type, dailyRate, capacity, RoomStatus.DISPONIVEL, new ArrayList<>());
    }

    /** Reconstroi um quarto vindo do banco. */
    public Room(String id, Long version, String number, RoomType type, BigDecimal dailyRate,
                int capacity, RoomStatus status, List<Booking> bookings) {
        this.id = id;
        this.version = version;
        this.number = number;
        this.type = type;
        this.dailyRate = dailyRate;
        this.capacity = capacity;
        this.status = status;
        this.bookings = new ArrayList<>(bookings);
    }

    public List<Booking> getBookings() {
        return Collections.unmodifiableList(bookings);
    }

    // ---------- regras ----------

    public boolean isBookable() {
        return status != RoomStatus.MANUTENCAO;
    }

    public boolean overlaps(LocalDate in, LocalDate out) {
        return bookings.stream().anyMatch(b -> b.checkIn().isBefore(out) && b.checkOut().isAfter(in));
    }

    public boolean hasBookingOf(String reservationId) {
        return bookings.stream().anyMatch(b -> b.reservationId().equals(reservationId));
    }

    public boolean isFreeFor(RoomType filter, LocalDate in, LocalDate out) {
        return isBookable() && (filter == null || filter == type) && !overlaps(in, out);
    }

    public void addBooking(String reservationId, LocalDate in, LocalDate out) {
        bookings.add(new Booking(reservationId, in, out));
    }

    /** @return true se removeu alguma coisa */
    public boolean removeBookingsOf(String reservationId) {
        return bookings.removeIf(b -> b.reservationId().equals(reservationId));
    }

    public boolean hasFutureBookings(LocalDate today) {
        return bookings.stream().anyMatch(b -> b.checkOut().isAfter(today));
    }

    public BigDecimal totalFor(LocalDate in, LocalDate out) {
        long nights = ChronoUnit.DAYS.between(in, out);
        return dailyRate.multiply(BigDecimal.valueOf(nights));
    }

    public void markOccupied(boolean occupied) {
        if (status == RoomStatus.MANUTENCAO) return;
        status = occupied ? RoomStatus.OCUPADO : RoomStatus.DISPONIVEL;
    }

    public void update(RoomData data) {
        this.number = data.number();
        this.type = data.type();
        this.dailyRate = data.dailyRate();
        this.capacity = data.capacity();
        if (data.status() != null) this.status = data.status();
    }
}
