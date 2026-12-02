package com.hotel.reservation.domain.service;

import com.hotel.reservation.domain.event.*;
import com.hotel.reservation.domain.exception.ForbiddenException;
import com.hotel.reservation.domain.exception.NotFoundException;
import com.hotel.reservation.domain.model.Guest;
import com.hotel.reservation.domain.model.Requester;
import com.hotel.reservation.domain.model.Reservation;
import com.hotel.reservation.domain.model.ReservationStatus;
import com.hotel.reservation.domain.port.EventPublisher;
import com.hotel.reservation.domain.repository.ReservationRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.function.Consumer;

public class ReservationService {

    private final ReservationRepository reservations;
    private final EventPublisher events;

    public ReservationService(ReservationRepository reservations, EventPublisher events) {
        this.reservations = reservations;
        this.events = events;
    }

    // ---------------- consultas ----------------

    public List<Reservation> list(Requester who) {
        return who.isStaff() ? reservations.findAll() : reservations.findByUserId(who.userId());
    }

    public Reservation get(String id, Requester who) {
        Reservation r = find(id);
        requireOwnerOrStaff(r, who);
        return r;
    }

    // ---------------- saga com o room-service ----------------

    public Reservation create(String userId, String roomId, LocalDate checkIn, LocalDate checkOut) {
        Reservation saved = reservations.save(Reservation.request(userId, roomId, checkIn, checkOut));
        // salva ANTES de publicar: quando o quarto responder, a reserva PENDENTE ja existe
        events.publish("reservation.requested",
                new ReservationRequested(saved.getId(), saved.getRoomId(), saved.getCheckIn(), saved.getCheckOut()));
        return saved;
    }

    /** Resposta do room-service. */
    public void handleRoomResult(RoomResult result) {
        Outcome outcome = OptimisticRetry.run(() -> applyRoomResult(result));

        switch (outcome.kind()) {
            case CONFIRMED -> {
                Reservation r = outcome.reservation();
                events.publish("reservation.confirmed", new ReservationConfirmed(
                        r.getId(), r.getUserId(), r.getRoomId(), r.getTotalValue(), r.getCheckIn(), r.getCheckOut()));
            }
            case RELEASE_ROOM -> {   // reserva foi cancelada enquanto aguardava: devolve o quarto
                Reservation r = outcome.reservation();
                events.publish("reservation.cancelled", new ReservationCancelled(r.getId(), r.getRoomId()));
            }
            default -> { }
        }
    }

    private Outcome applyRoomResult(RoomResult result) {
        Reservation r = reservations.findById(result.reservationId()).orElse(null);
        if (r == null) return new Outcome(Kind.IGNORED, null);

        if (r.getStatus() != ReservationStatus.PENDENTE) {
            return result.reserved() ? new Outcome(Kind.RELEASE_ROOM, r) : new Outcome(Kind.IGNORED, r);
        }
        if (result.reserved()) {
            r.confirm(result.totalValue(), result.capacity());
            reservations.save(r);
            return new Outcome(Kind.CONFIRMED, r);
        }
        r.reject(result.reason());
        reservations.save(r);
        return new Outcome(Kind.REJECTED, r);
    }

    private enum Kind { CONFIRMED, REJECTED, RELEASE_ROOM, IGNORED }

    private record Outcome(Kind kind, Reservation reservation) {}

    // ---------------- entrada / saida / cancelamento ----------------

    public Reservation checkIn(String id, Requester who) {
        requireStaff(who);
        Reservation r = mutate(id, Reservation::checkIn);
        events.publish("reservation.checkedin", new ReservationCheckedIn(r.getId(), r.getRoomId()));
        return r;
    }

    public Reservation checkOut(String id, Requester who) {
        requireStaff(who);
        Reservation r = mutate(id, Reservation::checkOut);
        events.publish("reservation.checkedout", new ReservationCheckedOut(r.getId(), r.getRoomId()));
        return r;
    }

    public Reservation cancel(String id, Requester who) {
        Reservation r = mutate(id, res -> {
            requireOwnerOrStaff(res, who);
            res.cancel();
        });
        events.publish("reservation.cancelled", new ReservationCancelled(r.getId(), r.getRoomId()));
        return r;
    }

    // ---------------- hospedes: colocar / tirar ----------------

    /** Acompanhantes sao gerenciados apenas pela equipe (ADMIN ou RECEPCIONISTA). */
    public Reservation addGuest(String id, String name, String document, Requester who) {
        return mutate(id, r -> {
            requireStaff(who);
            r.addGuest(name, document);
        });
    }

    public Reservation removeGuest(String id, String guestId, Requester who) {
        return mutate(id, r -> {
            requireStaff(who);
            r.removeGuest(guestId);
        });
    }

    // ---------------- helpers ----------------

    /**
     * Padrao do lock otimista: le -> aplica a regra -> salva.
     * Se outro processo salvou a mesma reserva no meio, o save falha e TUDO e refeito com os dados novos.
     */
    private Reservation mutate(String id, Consumer<Reservation> change) {
        return OptimisticRetry.run(() -> {
            Reservation r = find(id);
            change.accept(r);
            return reservations.save(r);
        });
    }

    private Reservation find(String id) {
        return reservations.findById(id).orElseThrow(() -> new NotFoundException("Reserva nao encontrada"));
    }

    private void requireStaff(Requester who) {
        if (!who.isStaff()) throw new ForbiddenException("Apenas administrador ou recepcionista");
    }

    private void requireOwnerOrStaff(Reservation r, Requester who) {
        if (!who.isStaff() && !r.getUserId().equals(who.userId()))
            throw new ForbiddenException("Esta reserva pertence a outro usuario");
    }
}
