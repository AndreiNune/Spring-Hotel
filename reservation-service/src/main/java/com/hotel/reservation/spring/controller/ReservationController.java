package com.hotel.reservation.spring.controller;

import com.hotel.reservation.domain.model.Requester;
import com.hotel.reservation.domain.model.Reservation;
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
                                      @RequestHeader("X-User-Id") String userId,
                                      @RequestHeader("X-User-Role") String role) {
        return respond(service.create(userId, req.roomId(), req.checkIn(), req.checkOut()), role);
    }

    @GetMapping
    public List<ReservationResponse> list(@RequestHeader("X-User-Id") String userId,
                                          @RequestHeader("X-User-Role") String role) {
        boolean mask = maskFor(role);
        return service.list(new Requester(userId, role)).stream()
                .map(reservation -> ReservationResponse.from(reservation, mask))
                .toList();
    }

    @GetMapping("/{id}")
    public ReservationResponse get(@PathVariable String id,
                                   @RequestHeader("X-User-Id") String userId,
                                   @RequestHeader("X-User-Role") String role) {
        return respond(service.get(id, new Requester(userId, role)), role);
    }

    @PostMapping("/{id}/check-in")
    public ReservationResponse checkIn(@PathVariable String id,
                                       @RequestHeader("X-User-Id") String userId,
                                       @RequestHeader("X-User-Role") String role) {
        return respond(service.checkIn(id, new Requester(userId, role)), role);
    }

    @PostMapping("/{id}/check-out")
    public ReservationResponse checkOut(@PathVariable String id,
                                        @RequestHeader("X-User-Id") String userId,
                                        @RequestHeader("X-User-Role") String role) {
        return respond(service.checkOut(id, new Requester(userId, role)), role);
    }

    @PostMapping("/{id}/cancel")
    public ReservationResponse cancel(@PathVariable String id,
                                      @RequestHeader("X-User-Id") String userId,
                                      @RequestHeader("X-User-Role") String role) {
        return respond(service.cancel(id, new Requester(userId, role)), role);
    }

    /** Coloca um acompanhante na estadia: somente ADMIN ou RECEPCIONISTA. */
    @PostMapping("/{id}/guests")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse addGuest(@PathVariable String id,
                                        @Valid @RequestBody GuestRequest req,
                                        @RequestHeader("X-User-Id") String userId,
                                        @RequestHeader("X-User-Role") String role) {
        return respond(service.addGuest(id, req.name(), req.document(), new Requester(userId, role)), role);
    }

    /** Tira um acompanhante da estadia: somente ADMIN ou RECEPCIONISTA. */
    @DeleteMapping("/{id}/guests/{guestId}")
    public ReservationResponse removeGuest(@PathVariable String id,
                                           @PathVariable String guestId,
                                           @RequestHeader("X-User-Id") String userId,
                                           @RequestHeader("X-User-Role") String role) {
        return respond(service.removeGuest(id, guestId, new Requester(userId, role)), role);
    }

    /** Documento completo so para ADMIN/RECEPCIONISTA; demais perfis recebem mascarado. */
    private static ReservationResponse respond(Reservation reservation, String role) {
        return ReservationResponse.from(reservation, maskFor(role));
    }

    private static boolean maskFor(String role) {
        return !isStaff(role);
    }

    private static boolean isStaff(String role) {
        return "ADMIN".equals(role) || "RECEPCIONISTA".equals(role);
    }
}
