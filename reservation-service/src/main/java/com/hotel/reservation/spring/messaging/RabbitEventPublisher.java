package com.hotel.reservation.spring.messaging;

import com.hotel.reservation.domain.port.EventPublisher;
import com.hotel.reservation.spring.config.RabbitConfig;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RabbitEventPublisher implements EventPublisher {

    private final RabbitTemplate rabbit;

    @Override
    public void publish(String routingKey, Object event) {
        rabbit.convertAndSend(RabbitConfig.EXCHANGE, routingKey, event);
    }
}
