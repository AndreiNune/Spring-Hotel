package com.hotel.room.domain.repository;

import com.hotel.room.domain.model.Room;

import java.util.List;
import java.util.Optional;

/** Porta de saida do dominio. A implementacao (MongoDB) fica na pasta spring/persistence. */
public interface RoomRepository {
    Optional<Room> findById(String id);
    Optional<Room> findByNumber(String number);
    List<Room> findAll();

    /**
     * Salva o quarto. Se outro processo alterou o mesmo quarto desde que ele foi lido,
     * lanca ConcurrencyConflictException (lock otimista).
     */
    Room save(Room room);

    void deleteById(String id);
}
