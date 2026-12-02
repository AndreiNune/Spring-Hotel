package com.hotel.room.domain.service;

import com.hotel.room.domain.exception.BusinessException;
import com.hotel.room.domain.exception.InvalidRequestException;
import com.hotel.room.domain.exception.NotFoundException;
import com.hotel.room.domain.model.Room;
import com.hotel.room.domain.model.RoomData;
import com.hotel.room.domain.model.RoomType;
import com.hotel.room.domain.repository.RoomRepository;

import java.time.LocalDate;
import java.util.List;

/** Administracao dos quartos (hospedagens) e consulta de disponibilidade. */
public class RoomService {

    private final RoomRepository rooms;

    public RoomService(RoomRepository rooms) {
        this.rooms = rooms;
    }

    public List<Room> list() {
        return rooms.findAll();
    }

    public Room get(String id) {
        return rooms.findById(id).orElseThrow(() -> new NotFoundException("Quarto nao encontrado"));
    }

    public Room create(RoomData data) {
        if (rooms.findByNumber(data.number()).isPresent())
            throw new BusinessException("Ja existe um quarto com o numero " + data.number());
        Room room = new Room(data.number(), data.type(), data.dailyRate(), data.capacity());
        room.update(data);
        return rooms.save(room);
    }

    /** ADMIN edita o quarto (numero, tipo, diaria, capacidade de hospedes, status). */
    public Room update(String id, RoomData data) {
        return OptimisticRetry.run(() -> {
            Room room = get(id);
            if (!room.getNumber().equals(data.number()) && rooms.findByNumber(data.number()).isPresent())
                throw new BusinessException("Ja existe um quarto com o numero " + data.number());
            room.update(data);
            return rooms.save(room);
        });
    }

    public void delete(String id) {
        Room room = get(id);
        if (room.hasFutureBookings(LocalDate.now()))
            throw new BusinessException("Quarto possui reservas futuras e nao pode ser removido");
        rooms.deleteById(id);
    }

    /** Quartos livres no periodo. */
    public List<Room> findAvailable(RoomType type, LocalDate checkIn, LocalDate checkOut) {
        validatePeriod(checkIn, checkOut);
        return rooms.findAll().stream()
                .filter(r -> r.isFreeFor(type, checkIn, checkOut))
                .toList();
    }

    /** "Tem quartos suficientes?" */
    public long countAvailable(RoomType type, LocalDate checkIn, LocalDate checkOut) {
        return findAvailable(type, checkIn, checkOut).size();
    }

    private void validatePeriod(LocalDate in, LocalDate out) {
        if (in == null || out == null || !out.isAfter(in))
            throw new InvalidRequestException("checkOut deve ser depois do checkIn");
    }
}
