package com.hotel.reservation.domain.port;

/** Porta de saida para mensageria. A implementacao (RabbitMQ) fica em spring/messaging. */
public interface EventPublisher {
    void publish(String routingKey, Object event);
}
