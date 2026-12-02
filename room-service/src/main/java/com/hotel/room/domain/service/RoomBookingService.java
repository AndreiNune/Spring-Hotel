package com.hotel.room.domain.service;

import com.hotel.room.domain.event.ReservationRequested;
import com.hotel.room.domain.event.RoomResult;
import com.hotel.room.domain.exception.ConcurrencyConflictException;
import com.hotel.room.domain.model.Room;
import com.hotel.room.domain.repository.RoomRepository;

/** Nucleo da concorrencia: reservar o quarto SEM overbooking, usando lock otimista (@Version). */
public class RoomBookingService {

    private final RoomRepository rooms;

    public RoomBookingService(RoomRepository rooms) {
        this.rooms = rooms;
    }

    public RoomResult tryReserve(ReservationRequested e) {
        try {
            return OptimisticRetry.run(() -> attempt(e));
        } catch (ConcurrencyConflictException ex) {
            return RoomResult.rejected(e.reservationId(),
                    "O quarto recebeu reservas simultaneas e a disputa nao foi resolvida; tente novamente.");
        }
    }

    /** UMA tentativa: le o quarto, valida, grava. O save falha se a versao mudou. */
    private RoomResult attempt(ReservationRequested e) {
        if (e.checkIn() == null || e.checkOut() == null || !e.checkOut().isAfter(e.checkIn())) {
            return RoomResult.rejected(e.reservationId(),
                    "Periodo invalido: o check-out precisa ser depois do check-in.");
        }

        Room room = rooms.findById(e.roomId()).orElse(null);
        if (room == null) {
            return RoomResult.rejected(e.reservationId(), "Quarto nao encontrado.");
        }
        if (!room.isBookable()) {
            return RoomResult.rejected(e.reservationId(), "O quarto esta em manutencao.");
        }

        // Mensagem repetida (RabbitMQ pode reentregar): ja reservado = sucesso, sem duplicar
        if (room.hasBookingOf(e.reservationId())) {
            return accepted(room, e);
        }

        if (room.overlaps(e.checkIn(), e.checkOut())) {
            return RoomResult.rejected(e.reservationId(),
                    "O quarto ja possui reserva nesse periodo. Escolha outras datas ou outro quarto.");
        }

        room.addBooking(e.reservationId(), e.checkIn(), e.checkOut());
        rooms.save(room);   // <-- se outro salvou antes, lanca ConcurrencyConflictException e o retry relê

        return accepted(room, e);
    }

    private RoomResult accepted(Room room, ReservationRequested e) {
        return RoomResult.accepted(e.reservationId(),
                room.totalFor(e.checkIn(), e.checkOut()), room.getCapacity());
    }

    /** Cancelamento: libera as datas do quarto. */
    public void release(String roomId, String reservationId) {
        OptimisticRetry.runVoid(() ->
                rooms.findById(roomId).ifPresent(room -> {
                    if (room.removeBookingsOf(reservationId)) rooms.save(room);
                }));
    }

    /** Check-in / check-out: muda o status do quarto. */
    public void setOccupied(String roomId, boolean occupied) {
        OptimisticRetry.runVoid(() ->
                rooms.findById(roomId).ifPresent(room -> {
                    room.markOccupied(occupied);
                    rooms.save(room);
                }));
    }
}
