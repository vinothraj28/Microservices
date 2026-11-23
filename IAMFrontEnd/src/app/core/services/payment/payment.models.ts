export type PaymentMethod = 'CREDIT_CARD' | 'DEBIT_CARD' | 'UPI' | 'WALLET' | 'NET_BANKING';

export type PaymentStatus =
  | 'INITIATED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED';

export interface InitiatePaymentRequest {
  bookingId: string;
  amount: number;
  paymentMethod: PaymentMethod;
}

export interface PaymentDetails {
  cardNumber: string | null;
  cardHolderName: string | null;
  expiryMonth: string | null;
  expiryYear: string | null;
  cvv: string | null;
  upiId: string | null;
  walletType: string | null;
}

export interface ProcessPaymentRequest {
  paymentId: string;
  paymentDetails: PaymentDetails;
}

export interface PaymentResponse {
  paymentId: string;
  bookingId: string;
  amount: number;
  paymentMethod: string;
  status: PaymentStatus;
  transactionId: string | null;
  message: string;
  paymentDate: string | null;
  createdAt: string | null;
}

export interface PaymentBooking {
  bookingId: string;
  userId: string;
  amount: number;
  paymentId?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
}
