package com.microservices.movie.configurations;

import com.microservices.movie.models.enums.BookingStatus;
import com.microservices.movie.repositories.SeatLockRepository;
import com.microservices.movie.repositories.BookingRepository;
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
@Profile("!dev")
@RequiredArgsConstructor
public class ScheduledTasks {

    private final SeatLockRepository seatLockRepository;
    private final BookingRepository bookingRepository;

    /**
     * Release expired seat locks on configurable schedule.
     */
    @Scheduled(
            fixedDelayString = "${movie.scheduler.prod.lock-expiry-ms:60000}",
            initialDelayString = "${movie.scheduler.prod.initial-delay-ms:60000}"
    )
    @Transactional
    public void releaseExpiredLocks() {
        LocalDateTime now = LocalDateTime.now();
        int expiredLocks = seatLockRepository.markExpiredLocks(now);

        if (expiredLocks > 0) {
            log.info("Releasing {} expired seat locks", expiredLocks);
        }
    }

    /**
     * Expire pending bookings that haven't been paid on configurable schedule.
     */
    @Scheduled(
            fixedDelayString = "${movie.scheduler.prod.booking-expiry-ms:120000}",
            initialDelayString = "${movie.scheduler.prod.initial-delay-ms:60000}"
    )
    @Transactional
    public void expirePendingBookings() {
        LocalDateTime now = LocalDateTime.now();
        List<UUID> lockIds = bookingRepository.findLockIdsForExpiredBookings(BookingStatus.PENDING, now);
        int expiredBookings = bookingRepository.markExpiredBookings(
                BookingStatus.PENDING,
                BookingStatus.EXPIRED,
                now
        );

        int expiredLinkedLocks = lockIds.isEmpty() ? 0 : seatLockRepository.markLocksExpiredByIds(lockIds);

        if (expiredBookings > 0 || expiredLinkedLocks > 0) {
            log.info("Expiring {} pending bookings and {} linked seat locks", expiredBookings, expiredLinkedLocks);
        }
    }

    @Scheduled(fixedDelayString = "${seat-lock.cleanup.interval:300000}", initialDelayString = "${seat-lock.cleanup.initial-delay:60000}")
    @Transactional
    public void cleanupExpiredLocks() {
        try {
            LocalDateTime cutoffTime = LocalDateTime.now();
            int deletedCount = seatLockRepository.deleteExpiredAndReleasedLocks(cutoffTime);
            if (deletedCount > 0) {
                log.info("Cleaned up {} expired and released seat locks", deletedCount);
            }
        } catch (Exception e) {
            log.error("Error during seat lock cleanup", e);
        }
    }
}
