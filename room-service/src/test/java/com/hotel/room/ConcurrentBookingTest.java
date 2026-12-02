package com.hotel.room;

import com.hotel.room.domain.event.ReservationRequested;
import com.hotel.room.domain.event.RoomResult;
import com.hotel.room.domain.model.Room;
import com.hotel.room.domain.model.RoomData;
import com.hotel.room.domain.model.RoomType;
import com.hotel.room.domain.service.RoomBookingService;
import com.hotel.room.domain.service.RoomService;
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

/** Precisa do MongoDB rodando em localhost:27017. */
@SpringBootTest
@TestPropertySource(properties = "spring.rabbitmq.listener.simple.auto-startup=false")
class ConcurrentBookingTest {

    @Autowired RoomService roomService;
    @Autowired RoomBookingService bookingService;

    @Test
    void apenasUmaReservaDeveSerConfirmada() throws Exception {
        Room room = roomService.create(new RoomData("T" + System.nanoTime(), RoomType.CASAL,
                new BigDecimal("200"), 2, null));

        int tentativas = 10;
        ExecutorService pool = Executors.newFixedThreadPool(tentativas);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<RoomResult>> futures = new ArrayList<>();

        for (int i = 0; i < tentativas; i++) {
            String reservationId = "res-" + i;
            futures.add(pool.submit(() -> {
                largada.await(); // todas comecam juntas
                return bookingService.tryReserve(new ReservationRequested(
                        reservationId, room.getId(),
                        LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 25)));
            }));
        }
        largada.countDown();

        long confirmadas = 0;
        for (Future<RoomResult> f : futures) if (f.get().reserved()) confirmadas++;
        pool.shutdown();

        assertEquals(1, confirmadas, "Somente 1 reserva pode ser confirmada para o mesmo quarto/periodo");
        assertEquals(1, roomService.get(room.getId()).getBookings().size());
    }
}
