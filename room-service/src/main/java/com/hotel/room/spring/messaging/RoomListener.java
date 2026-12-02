package com.hotel.room.spring.messaging;

import com.hotel.room.domain.event.*;
import com.hotel.room.domain.service.RoomBookingService;
import com.hotel.room.spring.config.RabbitConfig;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RoomListener {

    private final RoomBookingService bookingService;
    private final RabbitTemplate rabbit;

    @RabbitListener(queues = "room.reservation.requested")
    public void onReservationRequested(ReservationRequested e) {
        RoomResult result = bookingService.tryReserve(e);
        log.info("Reserva {} no quarto {} -> {}", e.reservationId(), e.roomId(),
                result.reserved() ? "RESERVADO" : "RECUSADO");
        rabbit.convertAndSend(RabbitConfig.EXCHANGE, "room.result", result);
    }

    @RabbitListener(queues = "room.reservation.cancelled")
    public void onCancelled(ReservationCancelled e) {
        bookingService.release(e.roomId(), e.reservationId());
    }

    @RabbitListener(queues = "room.reservation.checkedin")
    public void onCheckedIn(ReservationCheckedIn e) {
        bookingService.setOccupied(e.roomId(), true);
    }

    @RabbitListener(queues = "room.reservation.checkedout")
    public void onCheckedOut(ReservationCheckedOut e) {
        bookingService.setOccupied(e.roomId(), false);
    }
}
