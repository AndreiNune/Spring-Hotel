package com.hotel.gateway.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/** Resposta estavel quando um microsservico esta fora do ar. */
@RestController
public class FallbackController {

    @RequestMapping(
            value = "/fallback/service-unavailable",
            method = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT,
                    RequestMethod.PATCH, RequestMethod.DELETE})
    public ResponseEntity<Map<String, Object>> serviceUnavailable() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "error", "Servico temporariamente indisponivel. Tente novamente.",
                "status", 503,
                "timestamp", Instant.now().toString()));
    }
}
