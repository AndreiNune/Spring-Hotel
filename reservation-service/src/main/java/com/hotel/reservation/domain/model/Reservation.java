package com.hotel.reservation.domain.model;

import com.hotel.reservation.domain.exception.BusinessException;
import com.hotel.reservation.domain.exception.InvalidRequestException;
import com.hotel.reservation.domain.exception.NotFoundException;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/** Reserva/estadia. Todas as regras de transicao de status e de hospedes ficam aqui. */
@Getter
public class Reservation {

    private final String id;
    private final Long version;            // controle do lock otimista
    private final String userId;
    private final String roomId;
    private final LocalDate checkIn;
    private final LocalDate checkOut;
    private BigDecimal totalValue;
    private Integer roomCapacity;          // informada pelo room-service ao confirmar
    private String rejectionReason;        // explicacao quando o room-service recusa
    private ReservationStatus status;
    private final List<Guest> guests;

    /** Nova reserva (nasce PENDENTE, aguardando resposta do room-service). */
    public static Reservation request(String userId, String roomId, LocalDate checkIn, LocalDate checkOut) {
        if (roomId == null || roomId.isBlank()) throw new InvalidRequestException("roomId obrigatorio");
        if (checkIn == null || checkOut == null || !checkOut.isAfter(checkIn))
            throw new InvalidRequestException("checkOut deve ser depois do checkIn");
        if (checkIn.isBefore(LocalDate.now()))
            throw new InvalidRequestException("checkIn nao pode estar no passado");
        return new Reservation(null, null, userId, roomId, checkIn, checkOut, null, null, null,
                ReservationStatus.PENDENTE, new ArrayList<>());
    }

    /** Reconstroi do banco. */
    public Reservation(String id, Long version, String userId, String roomId, LocalDate checkIn,
                       LocalDate checkOut, BigDecimal totalValue, Integer roomCapacity, String rejectionReason,
                       ReservationStatus status, List<Guest> guests) {
        this.id = id;
        this.version = version;
        this.userId = userId;
        this.roomId = roomId;
        this.checkIn = checkIn;
        this.checkOut = checkOut;
        this.totalValue = totalValue;
        this.roomCapacity = roomCapacity;
        this.rejectionReason = rejectionReason;
        this.status = status;
        this.guests = new ArrayList<>(guests);
    }

    public List<Guest> getGuests() {
        return Collections.unmodifiableList(guests);
    }

    // ---------- transicoes de status ----------

    public void confirm(BigDecimal total, Integer capacity) {
        this.status = ReservationStatus.CONFIRMADA;
        this.totalValue = total;
        this.roomCapacity = capacity;
        this.rejectionReason = null;
    }

    public void reject(String reason) {
        this.status = ReservationStatus.RECUSADA;
        this.rejectionReason = (reason == null || reason.isBlank())
                ? "O quarto recusou a reserva."
                : reason;
    }

    public void cancel() {
        switch (status) {
            case CHECKIN, CHECKOUT -> throw new BusinessException("Nao e possivel cancelar apos o check-in");
            case CANCELADA -> throw new BusinessException("Reserva ja cancelada");
            case RECUSADA -> throw new BusinessException("Reserva recusada nao pode ser cancelada");
            default -> this.status = ReservationStatus.CANCELADA;
        }
    }

    public void checkIn() {
        if (status != ReservationStatus.CONFIRMADA)
            throw new BusinessException("So reservas confirmadas podem fazer check-in");
        if (guests.isEmpty())
            throw new BusinessException("Cadastre ao menos um hospede antes do check-in");
        this.status = ReservationStatus.CHECKIN;
    }

    public void checkOut() {
        if (status != ReservationStatus.CHECKIN)
            throw new BusinessException("Check-out exige check-in previo");
        this.status = ReservationStatus.CHECKOUT;
    }

    // ---------- hospedes (colocar / tirar) ----------

    public Guest addGuest(String name, String document) {
        requireGuestsEditable();
        if (name == null || name.isBlank()) throw new InvalidRequestException("Nome do hospede obrigatorio");
        if (document == null || document.isBlank()) throw new InvalidRequestException("Documento do hospede obrigatorio");
        if (roomCapacity != null && guests.size() >= roomCapacity)
            throw new BusinessException("Capacidade maxima do quarto atingida (" + roomCapacity + " hospedes)");
        if (guests.stream().anyMatch(g -> g.document().equalsIgnoreCase(document.trim())))
            throw new BusinessException("Hospede com este documento ja esta cadastrado");

        Guest guest = new Guest(UUID.randomUUID().toString(), name.trim(), document.trim());
        guests.add(guest);
        return guest;
    }

    public void removeGuest(String guestId) {
        requireGuestsEditable();
        if (!guests.removeIf(g -> g.id().equals(guestId)))
            throw new NotFoundException("Hospede nao encontrado nesta reserva");
    }

    private void requireGuestsEditable() {
        if (status != ReservationStatus.CONFIRMADA && status != ReservationStatus.CHECKIN)
            throw new BusinessException("Hospedes so podem ser alterados em reservas CONFIRMADA ou em CHECKIN");
    }
}
