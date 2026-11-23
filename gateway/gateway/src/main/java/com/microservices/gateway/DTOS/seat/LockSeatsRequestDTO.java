package com.microservices.gateway.DTOS.seat;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.util.List;

/**
 * DTO for locking seats request
 * 
 * @param showId UUID of the show
 * @param seatIds List of seat IDs to lock
 * @param userId legacy request field, ignored by the controller
 */
public record LockSeatsRequestDTO(
        @NotBlank(message = "Show ID is required")
        String showId,

        @NotNull(message = "Seat IDs are required")
        @NotEmpty(message = "At least one seat ID is required")
        List<String> seatIds,

        @Schema(description = "Legacy request field; ignored in favor of the authenticated user ID", deprecated = true)
        String userId
) {
}
