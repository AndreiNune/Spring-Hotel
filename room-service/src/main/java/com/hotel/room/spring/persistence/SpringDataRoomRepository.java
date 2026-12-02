package com.hotel.room.spring.persistence;

import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface SpringDataRoomRepository extends MongoRepository<RoomDocument, String> {
    Optional<RoomDocument> findByNumber(String number);
}
