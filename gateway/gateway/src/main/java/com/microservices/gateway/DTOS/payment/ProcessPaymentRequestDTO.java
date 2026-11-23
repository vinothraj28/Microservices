package com.microservices.gateway.DTOS.payment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * DTO for processing an initiated payment.
 *
 * @param paymentId UUID of the payment to process
 * @param paymentDetails payment method specific details
 */
public record ProcessPaymentRequestDTO(
        @NotBlank(message = "Payment ID is required")
        String paymentId,

        @NotNull(message = "Payment details are required")
        @Valid
        PaymentDetailsDTO paymentDetails
) {
}
