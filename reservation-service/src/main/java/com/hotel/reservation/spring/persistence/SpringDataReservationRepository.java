package com.hotel.reservation.spring.persistence;

import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface SpringDataReservationRepository extends MongoRepository<ReservationDocument, String> {
    List<ReservationDocument> findByUserIdOrderByCheckInDesc(String userId);
}
