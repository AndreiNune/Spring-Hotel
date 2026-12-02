package com.hotel.room.domain.service;

import com.hotel.room.domain.exception.ConcurrencyConflictException;

import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;

/**
 * Executa a acao (ler -> alterar -> salvar). Se perder a disputa (outro salvou primeiro),
 * le tudo de novo e tenta outra vez. Esse e o "retry" do lock otimista.
 */
public final class OptimisticRetry {

    private static final int MAX_ATTEMPTS = 10;

    private OptimisticRetry() {}

    public static <T> T run(Supplier<T> action) {
        for (int attempt = 1; ; attempt++) {
            try {
                return action.get();
            } catch (ConcurrencyConflictException e) {
                if (attempt >= MAX_ATTEMPTS) throw e;
                pause();
            }
        }
    }

    public static void runVoid(Runnable action) {
        run(() -> {
            action.run();
            return null;
        });
    }

    private static void pause() {
        try {
            Thread.sleep(ThreadLocalRandom.current().nextLong(5, 25));
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }
}
