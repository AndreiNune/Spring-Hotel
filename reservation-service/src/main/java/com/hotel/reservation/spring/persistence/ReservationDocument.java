package com.hotel.reservation.spring.persistence;

import com.hotel.reservation.domain.model.ReservationStatus;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Document("reservations")
@Getter @Setter @NoArgsConstructor
public class ReservationDocument {

    @Id
    private String id;

    /** LOCK OTIMISTA */
    @Version
    private Long version;

    @Indexed
    private String userId;
    private String roomId;
    private LocalDate checkIn;
    private LocalDate checkOut;
    private BigDecimal totalValue;
    private Integer roomCapacity;
    private String rejectionReason;
    private ReservationStatus status;
    private List<GuestDocument> guests = new ArrayList<>();
}
