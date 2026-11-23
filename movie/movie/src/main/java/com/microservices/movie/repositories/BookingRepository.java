package com.microservices.movie.repositories;

import com.microservices.movie.models.entities.Booking;
import com.microservices.movie.models.enums.BookingStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface BookingRepository extends JpaRepository<Booking, UUID> {
    Page<Booking> findByUserId(UUID userId, Pageable pageable);
    Page<Booking> findByUserIdAndStatus(UUID userId, BookingStatus status, Pageable pageable);
    List<Booking> findByShowId(UUID showId);
    List<Booking> findByUserIdOrderByCreatedAtDesc(UUID userId);
    List<Booking> findByShow_IdAndStatus(UUID showId, BookingStatus status);
    
    @Query("SELECT b FROM Booking b WHERE b.status = :status AND b.expiresAt < :expiryTime")
    List<Booking> findExpiredBookings(@Param("status") BookingStatus status, 
                                     @Param("expiryTime") LocalDateTime expiryTime);

    @Query("SELECT DISTINCT b.lockId FROM Booking b WHERE b.status = :status AND b.expiresAt < :expiryTime AND b.lockId IS NOT NULL")
    List<UUID> findLockIdsForExpiredBookings(@Param("status") BookingStatus status,
                                             @Param("expiryTime") LocalDateTime expiryTime);

    @Modifying
    @Query("UPDATE Booking b SET b.status = :targetStatus WHERE b.status = :sourceStatus AND b.expiresAt < :expiryTime")
    int markExpiredBookings(@Param("sourceStatus") BookingStatus sourceStatus,
                            @Param("targetStatus") BookingStatus targetStatus,
                            @Param("expiryTime") LocalDateTime expiryTime);
}
