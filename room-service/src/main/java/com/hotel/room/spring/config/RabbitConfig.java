package com.hotel.room.spring.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.DefaultJackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JavaTypeMapper;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitConfig {

    public static final String EXCHANGE = "hotel.events";

    @Bean
    TopicExchange hotelExchange() {
        return new TopicExchange(EXCHANGE);
    }

    /** JSON. O tipo vem do parametro do @RabbitListener, entao cada servico pode ter seus proprios records. */
    @Bean
    Jackson2JsonMessageConverter messageConverter(ObjectMapper objectMapper) {
        Jackson2JsonMessageConverter converter = new Jackson2JsonMessageConverter(objectMapper);
        DefaultJackson2JavaTypeMapper mapper = new DefaultJackson2JavaTypeMapper();
        mapper.setTypePrecedence(Jackson2JavaTypeMapper.TypePrecedence.INFERRED);
        converter.setJavaTypeMapper(mapper);
        return converter;
    }

    @Bean Queue requestedQueue()  { return new Queue("room.reservation.requested", true); }
    @Bean Queue cancelledQueue()  { return new Queue("room.reservation.cancelled", true); }
    @Bean Queue checkedInQueue()  { return new Queue("room.reservation.checkedin", true); }
    @Bean Queue checkedOutQueue() { return new Queue("room.reservation.checkedout", true); }

    @Bean Binding bindRequested(Queue requestedQueue, TopicExchange ex) {
        return BindingBuilder.bind(requestedQueue).to(ex).with("reservation.requested");
    }
    @Bean Binding bindCancelled(Queue cancelledQueue, TopicExchange ex) {
        return BindingBuilder.bind(cancelledQueue).to(ex).with("reservation.cancelled");
    }
    @Bean Binding bindCheckedIn(Queue checkedInQueue, TopicExchange ex) {
        return BindingBuilder.bind(checkedInQueue).to(ex).with("reservation.checkedin");
    }
    @Bean Binding bindCheckedOut(Queue checkedOutQueue, TopicExchange ex) {
        return BindingBuilder.bind(checkedOutQueue).to(ex).with("reservation.checkedout");
    }
}
