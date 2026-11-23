package com.microservices.movie.configurations;

import com.microservices.movie.models.enums.BookingStatus;
import com.microservices.movie.repositories.BookingRepository;
import com.microservices.movie.repositories.SeatLockRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Slf4j
@Component
@Profile("dev")
@RequiredArgsConstructor
public class DevScheduledTasks {

    private final SeatLockRepository seatLockRepository;
    private final BookingRepository bookingRepository;

    /**
     * DEV profile: run a single, low-impact sweep and rely on bulk updates.
     */
    @Scheduled(
            fixedDelayString = "${movie.scheduler.dev.interval-ms:300000}",
            initialDelayString = "${movie.scheduler.dev.initial-delay-ms:60000}"
    )
    @Transactional
    public void runLowImpactExpirySweep() {
        LocalDateTime now = LocalDateTime.now();
        List<UUID> lockIds = bookingRepository.findLockIdsForExpiredBookings(BookingStatus.PENDING, now);

        int expiredBookings = bookingRepository.markExpiredBookings(
                BookingStatus.PENDING,
                BookingStatus.EXPIRED,
                now
        );
        int bookingLinkedLocksExpired = lockIds.isEmpty() ? 0 : seatLockRepository.markLocksExpiredByIds(lockIds);
        int expiredLocks = seatLockRepository.markExpiredLocks(now);

        if (expiredBookings > 0 || bookingLinkedLocksExpired > 0 || expiredLocks > 0) {
            log.info(
                    "DEV scheduler sweep: expiredBookings={}, bookingLinkedLocksExpired={}, expiredLocks={}",
                    expiredBookings,
                    bookingLinkedLocksExpired,
                    expiredLocks
            );
        }
    }
}
