package com.hotel.room.spring.persistence;

import com.hotel.room.domain.exception.BusinessException;
import com.hotel.room.domain.exception.ConcurrencyConflictException;
import com.hotel.room.domain.model.Booking;
import com.hotel.room.domain.model.Room;
import com.hotel.room.domain.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/** Adaptador: implementa a porta do dominio com Spring Data MongoDB e traduz as excecoes. */
@Repository
@RequiredArgsConstructor
public class MongoRoomRepository implements RoomRepository {

    private final SpringDataRoomRepository mongo;

    @Override
    public Optional<Room> findById(String id) {
        return mongo.findById(id).map(this::toDomain);
    }

    @Override
    public Optional<Room> findByNumber(String number) {
        return mongo.findByNumber(number).map(this::toDomain);
    }

    @Override
    public List<Room> findAll() {
        return mongo.findAll().stream().map(this::toDomain).toList();
    }

    @Override
    public Room save(Room room) {
        try {
            return toDomain(mongo.save(toDocument(room)));
        } catch (OptimisticLockingFailureException e) {
            throw new ConcurrencyConflictException("Quarto alterado por outro processo", e);
        } catch (DuplicateKeyException e) {
            throw new BusinessException("Ja existe um quarto com o numero " + room.getNumber());
        }
    }

    @Override
    public void deleteById(String id) {
        mongo.deleteById(id);
    }

    // ---------- mapeamento domain <-> documento ----------

    private RoomDocument toDocument(Room r) {
        RoomDocument d = new RoomDocument();
        d.setId(r.getId());
        d.setVersion(r.getVersion());
        d.setNumber(r.getNumber());
        d.setType(r.getType());
        d.setDailyRate(r.getDailyRate());
        d.setCapacity(r.getCapacity());
        d.setStatus(r.getStatus());
        List<BookingDocument> bookings = new ArrayList<>();
        for (Booking b : r.getBookings()) {
            bookings.add(new BookingDocument(b.reservationId(), b.checkIn(), b.checkOut()));
        }
        d.setBookings(bookings);
        return d;
    }

    private Room toDomain(RoomDocument d) {
        List<Booking> bookings = d.getBookings() == null ? List.of()
                : d.getBookings().stream()
                        .map(b -> new Booking(b.getReservationId(), b.getCheckIn(), b.getCheckOut()))
                        .toList();
        return new Room(d.getId(), d.getVersion(), d.getNumber(), d.getType(), d.getDailyRate(),
                d.getCapacity(), d.getStatus(), bookings);
    }
}
