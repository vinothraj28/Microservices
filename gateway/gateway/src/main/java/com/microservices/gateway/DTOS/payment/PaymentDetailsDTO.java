package com.microservices.gateway.DTOS.payment;

/**
 * DTO carrying payment instrument details for process-payment requests.
 * Fields are method-specific and validated by downstream payment integration.
 */
public record PaymentDetailsDTO(
        String cardNumber,
        String cardHolderName,
        String expiryMonth,
        String expiryYear,
        String cvv,
        String upiId,
        String walletType
) {
}
