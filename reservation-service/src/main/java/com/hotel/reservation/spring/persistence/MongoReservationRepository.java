package com.hotel.reservation.spring.persistence;

import com.hotel.reservation.domain.exception.ConcurrencyConflictException;
import com.hotel.reservation.domain.model.Guest;
import com.hotel.reservation.domain.model.Reservation;
import com.hotel.reservation.domain.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/** Adaptador: porta do dominio -> Spring Data MongoDB. */
@Repository
@RequiredArgsConstructor
public class MongoReservationRepository implements ReservationRepository {

    private final SpringDataReservationRepository mongo;

    @Override
    public Optional<Reservation> findById(String id) {
        return mongo.findById(id).map(this::toDomain);
    }

    @Override
    public List<Reservation> findAll() {
        return mongo.findAll().stream().map(this::toDomain).toList();
    }

    @Override
    public List<Reservation> findByUserId(String userId) {
        return mongo.findByUserIdOrderByCheckInDesc(userId).stream().map(this::toDomain).toList();
    }

    @Override
    public Reservation save(Reservation r) {
        try {
            return toDomain(mongo.save(toDocument(r)));
        } catch (OptimisticLockingFailureException e) {
            throw new ConcurrencyConflictException("Reserva alterada por outro processo", e);
        }
    }

    private ReservationDocument toDocument(Reservation r) {
        ReservationDocument d = new ReservationDocument();
        d.setId(r.getId());
        d.setVersion(r.getVersion());
        d.setUserId(r.getUserId());
        d.setRoomId(r.getRoomId());
        d.setCheckIn(r.getCheckIn());
        d.setCheckOut(r.getCheckOut());
        d.setTotalValue(r.getTotalValue());
        d.setRoomCapacity(r.getRoomCapacity());
        d.setRejectionReason(r.getRejectionReason());
        d.setStatus(r.getStatus());
        d.setGuests(r.getGuests().stream()
                .map(g -> new GuestDocument(g.id(), g.name(), g.document()))
                .collect(java.util.stream.Collectors.toCollection(java.util.ArrayList::new)));
        return d;
    }

    private Reservation toDomain(ReservationDocument d) {
        List<Guest> guests = d.getGuests() == null ? List.of()
                : d.getGuests().stream().map(g -> new Guest(g.getId(), g.getName(), g.getDocument())).toList();
        return new Reservation(d.getId(), d.getVersion(), d.getUserId(), d.getRoomId(), d.getCheckIn(),
                d.getCheckOut(), d.getTotalValue(), d.getRoomCapacity(), d.getRejectionReason(), d.getStatus(),
                guests);
    }
}
