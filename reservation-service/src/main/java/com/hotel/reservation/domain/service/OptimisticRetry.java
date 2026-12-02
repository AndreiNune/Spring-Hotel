package com.hotel.reservation.domain.service;

import com.hotel.reservation.domain.exception.ConcurrencyConflictException;

import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;

/** Repete (ler -> alterar -> salvar) quando perde a disputa do lock otimista. */
public final class OptimisticRetry {

    private static final int MAX_ATTEMPTS = 10;

    private OptimisticRetry() {}

    public static <T> T run(Supplier<T> action) {
        for (int attempt = 1; ; attempt++) {
            try {
                return action.get();
            } catch (ConcurrencyConflictException e) {
                if (attempt >= MAX_ATTEMPTS) throw e;
                try {
                    Thread.sleep(ThreadLocalRandom.current().nextLong(5, 25));
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }
        }
    }
}
