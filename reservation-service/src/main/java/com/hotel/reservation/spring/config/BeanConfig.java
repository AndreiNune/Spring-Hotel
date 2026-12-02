package com.hotel.reservation.spring.config;

import com.hotel.reservation.domain.port.EventPublisher;
import com.hotel.reservation.domain.repository.ReservationRepository;
import com.hotel.reservation.domain.service.ReservationService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class BeanConfig {

    @Bean
    ReservationService reservationService(ReservationRepository repo, EventPublisher publisher) {
        return new ReservationService(repo, publisher);
    }
}
