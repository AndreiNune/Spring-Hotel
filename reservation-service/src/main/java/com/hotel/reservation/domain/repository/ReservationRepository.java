package com.hotel.reservation.domain.repository;

import com.hotel.reservation.domain.model.Reservation;

import java.util.List;
import java.util.Optional;

public interface ReservationRepository {
    Optional<Reservation> findById(String id);
    List<Reservation> findAll();
    List<Reservation> findByUserId(String userId);

    /**
     * Salva a reserva. Se outro processo alterou a mesma reserva desde a leitura,
     * lanca ConcurrencyConflictException (lock otimista).
     */
    Reservation save(Reservation reservation);
}
