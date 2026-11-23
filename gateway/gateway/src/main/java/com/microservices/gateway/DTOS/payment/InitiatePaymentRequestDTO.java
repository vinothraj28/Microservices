package com.microservices.gateway.DTOS.payment;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;

/**
 * DTO for initiating a payment
 * 
 * @param bookingId UUID of the booking
 * @param amount Amount to be paid
 * @param paymentMethod Payment method (CREDIT_CARD, DEBIT_CARD, UPI, WALLET, NET_BANKING)
 * @param userId legacy request field, ignored by the controller
 */
public record InitiatePaymentRequestDTO(
        @NotBlank(message = "Booking ID is required")
        String bookingId,

        @NotNull(message = "Amount is required")
        @Positive(message = "Amount must be greater than zero")
        Double amount,

        @NotBlank(message = "Payment method is required")
        @Pattern(regexp = "CREDIT_CARD|DEBIT_CARD|UPI|WALLET|NET_BANKING", 
                 message = "Invalid payment method")
        String paymentMethod,

        @Schema(description = "Legacy request field; ignored in favor of the authenticated user ID", deprecated = true)
        String userId
) {
}
