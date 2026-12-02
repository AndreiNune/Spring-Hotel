package com.hotel.reservation.spring.messaging;

import com.hotel.reservation.domain.event.RoomResult;
import com.hotel.reservation.domain.service.ReservationService;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ReservationListener {

    private final ReservationService service;

    @RabbitListener(queues = "reservation.room.result")
    public void onRoomResult(RoomResult result) {
        service.handleRoomResult(result);
    }
}
