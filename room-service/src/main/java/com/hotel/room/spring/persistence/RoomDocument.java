package com.hotel.room.spring.persistence;

import com.hotel.room.domain.model.RoomStatus;
import com.hotel.room.domain.model.RoomType;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Document("rooms")
@Getter @Setter @NoArgsConstructor
public class RoomDocument {

    @Id
    private String id;

    /** LOCK OTIMISTA: o Spring Data incrementa a cada save e recusa o save se a versao estiver velha. */
    @Version
    private Long version;

    @Indexed(unique = true)
    private String number;
    private RoomType type;
    private BigDecimal dailyRate;
    private int capacity;
    private RoomStatus status;
    private List<BookingDocument> bookings = new ArrayList<>();
}
