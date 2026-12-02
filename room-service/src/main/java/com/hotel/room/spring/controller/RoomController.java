package com.hotel.room.spring.controller;

import com.hotel.room.domain.model.RoomType;
import com.hotel.room.domain.service.RoomService;
import com.hotel.room.spring.dto.RoomRequest;
import com.hotel.room.spring.dto.RoomResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Escrita (POST/PUT/DELETE) so para ADMIN: regra aplicada no gateway. */
@RestController
@RequestMapping("/rooms")
@RequiredArgsConstructor
public class RoomController {

    private final RoomService service;

    @GetMapping
    public List<RoomResponse> list() {
        return service.list().stream().map(RoomResponse::from).toList();
    }

    @GetMapping("/{id}")
    public RoomResponse get(@PathVariable String id) {
        return RoomResponse.from(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RoomResponse create(@Valid @RequestBody RoomRequest req) {
        return RoomResponse.from(service.create(req.toData()));
    }

    @PutMapping("/{id}")
    public RoomResponse update(@PathVariable String id, @Valid @RequestBody RoomRequest req) {
        return RoomResponse.from(service.update(id, req.toData()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        service.delete(id);
    }

    /** Tem quartos suficientes? GET /rooms/availability?checkIn=2026-12-20&checkOut=2026-12-25&type=CASAL */
    @GetMapping("/availability")
    public Map<String, Object> availability(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
            @RequestParam(required = false) RoomType type) {
        return Map.of("available", service.countAvailable(type, checkIn, checkOut));
    }

    /** Lista dos quartos livres no periodo. */
    @GetMapping("/available")
    public List<RoomResponse> available(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
            @RequestParam(required = false) RoomType type) {
        return service.findAvailable(type, checkIn, checkOut).stream().map(RoomResponse::from).toList();
    }
}
