package com.microservices.gateway.DTOS.booking;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.util.List;

/**
 * DTO for creating a booking request
 * Contains user, show, and seat information
 * 
 * @param userId legacy request field, ignored by the controller
 * @param showId UUID of the show being booked
 * @param seatIds List of seat IDs to book
 * @param lockId UUID of the seat lock (from SeatService.lockSeats)
 * @param email Email for booking confirmation
 * @param phone Phone number for booking contact
 */
public record CreateBookingRequestDTO(
        @Schema(description = "Legacy request field; ignored in favor of the authenticated user ID", deprecated = true)
        String userId,

        @NotBlank(message = "Show ID is required")
        String showId,

        @NotNull(message = "Seat IDs are required")
        @NotEmpty(message = "At least one seat ID is required")
        List<String> seatIds,

        @NotBlank(message = "Lock ID is required")
        String lockId,

        @NotBlank(message = "Email is required")
        @Email(message = "Email should be valid")
        String email,

        String phone
) {
}

