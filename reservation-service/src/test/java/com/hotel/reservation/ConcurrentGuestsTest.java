package com.hotel.reservation;

import com.hotel.reservation.domain.exception.BusinessException;
import com.hotel.reservation.domain.model.Requester;
import com.hotel.reservation.domain.model.Reservation;
import com.hotel.reservation.domain.repository.ReservationRepository;
import com.hotel.reservation.domain.service.ReservationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

/** Precisa do MongoDB rodando em localhost:27017. */
@SpringBootTest
@TestPropertySource(properties = "spring.rabbitmq.listener.simple.auto-startup=false")
class ConcurrentGuestsTest {

    @Autowired ReservationRepository repo;
    @Autowired ReservationService service;

    @Test
    void quartoComCapacidade2NuncaTemMaisDe2Hospedes() throws Exception {
        Reservation r = Reservation.request("user-1", "room-1",
                LocalDate.now().plusDays(10), LocalDate.now().plusDays(12));
        r.confirm(new BigDecimal("400"), 2);          // capacidade do quarto = 2
        String id = repo.save(r).getId();

        Requester admin = new Requester("admin-1", "ADMIN");
        int tentativas = 10;
        ExecutorService pool = Executors.newFixedThreadPool(tentativas);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Reservation>> futures = new ArrayList<>();

        for (int i = 0; i < tentativas; i++) {
            int n = i;
            futures.add(pool.submit(() -> {
                largada.await();
                return service.addGuest(id, "Hospede " + n, "DOC-" + n, admin);
            }));
        }
        largada.countDown();

        int adicionados = 0;
        for (Future<Reservation> f : futures) {
            try {
                f.get();
                adicionados++;
            } catch (ExecutionException e) {
                if (!(e.getCause() instanceof BusinessException)) fail("Erro inesperado: " + e.getCause());
            }
        }
        pool.shutdown();

        assertEquals(2, adicionados);
        assertEquals(2, repo.findById(id).orElseThrow().getGuests().size());
    }
}
