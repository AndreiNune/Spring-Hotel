package com.hotel.reservation.spring.controller;

import com.hotel.reservation.domain.model.Requester;
import com.hotel.reservation.domain.service.ReservationService;
import com.hotel.reservation.spring.dto.CreateReservationRequest;
import com.hotel.reservation.spring.dto.GuestRequest;
import com.hotel.reservation.spring.dto.ReservationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** X-User-Id e X-User-Role sao inseridos pelo gateway depois de validar o JWT. */
@RestController
@RequestMapping("/reservations")
@RequiredArgsConstructor
public class ReservationController {

    private final ReservationService service;

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED) // 202: a confirmacao e assincrona (status PENDENTE ate o quarto responder)
    public ReservationResponse create(@Valid @RequestBody CreateReservationRequest req,
                                      @RequestHeader("X-User-Id") String userId) {
        return ReservationResponse.from(service.create(userId, req.roomId(), req.checkIn(), req.checkOut()));
    }

    @GetMapping
    public List<ReservationResponse> list(@RequestHeader("X-User-Id") String userId,
                                          @RequestHeader("X-User-Role") String role) {
        return service.list(new Requester(userId, role)).stream().map(ReservationResponse::from).toList();
    }

    @GetMapping("/{id}")
    public ReservationResponse get(@PathVariable String id,
                                   @RequestHeader("X-User-Id") String userId,
                                   @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.get(id, new Requester(userId, role)));
    }

    @PostMapping("/{id}/check-in")
    public ReservationResponse checkIn(@PathVariable String id,
                                       @RequestHeader("X-User-Id") String userId,
                                       @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.checkIn(id, new Requester(userId, role)));
    }

    @PostMapping("/{id}/check-out")
    public ReservationResponse checkOut(@PathVariable String id,
                                        @RequestHeader("X-User-Id") String userId,
                                        @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.checkOut(id, new Requester(userId, role)));
    }

    @PostMapping("/{id}/cancel")
    public ReservationResponse cancel(@PathVariable String id,
                                      @RequestHeader("X-User-Id") String userId,
                                      @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.cancel(id, new Requester(userId, role)));
    }

    /** Coloca um hospede na estadia (ADMIN/RECEPCIONISTA). */
    @PostMapping("/{id}/guests")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse addGuest(@PathVariable String id,
                                        @Valid @RequestBody GuestRequest req,
                                        @RequestHeader("X-User-Id") String userId,
                                        @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.addGuest(id, req.name(), req.document(), new Requester(userId, role)));
    }

    /** Tira um hospede da estadia (ADMIN/RECEPCIONISTA). */
    @DeleteMapping("/{id}/guests/{guestId}")
    public ReservationResponse removeGuest(@PathVariable String id,
                                           @PathVariable String guestId,
                                           @RequestHeader("X-User-Id") String userId,
                                           @RequestHeader("X-User-Role") String role) {
        return ReservationResponse.from(service.removeGuest(id, guestId, new Requester(userId, role)));
    }
}
