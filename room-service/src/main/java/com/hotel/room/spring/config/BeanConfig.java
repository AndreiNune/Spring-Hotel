package com.hotel.room.spring.config;

import com.hotel.room.domain.repository.RoomRepository;
import com.hotel.room.domain.service.RoomBookingService;
import com.hotel.room.domain.service.RoomService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Liga o dominio (Java puro) ao Spring. */
@Configuration
public class BeanConfig {

    @Bean
    RoomService roomService(RoomRepository rooms) {
        return new RoomService(rooms);
    }

    @Bean
    RoomBookingService roomBookingService(RoomRepository rooms) {
        return new RoomBookingService(rooms);
    }
}
