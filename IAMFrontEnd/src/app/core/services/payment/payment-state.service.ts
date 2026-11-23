import { Injectable, signal } from '@angular/core';
import { PaymentBooking, PaymentMethod, PaymentStatus } from './payment.models';

const STORAGE_KEY = 'pending_payment';

@Injectable({ providedIn: 'root' })
export class PaymentStateService {
  private readonly state = signal<PaymentBooking | null>(this.restore());
  readonly booking = this.state.asReadonly();

  start(booking: PaymentBooking): void {
    this.save(booking);
  }

  setPaymentId(paymentId: string): void {
    const booking = this.state();
    if (!booking) {
      throw new Error('No pending booking is available.');
    }
    this.save({ ...booking, paymentId });
  }

  setPayment(
    paymentId: string,
    paymentMethod: PaymentMethod,
    paymentStatus: PaymentStatus,
  ): void {
    const booking = this.state();
    if (!booking) {
      throw new Error('No pending booking is available.');
    }
    this.save({ ...booking, paymentId, paymentMethod, paymentStatus });
  }

  clear(): void {
    this.state.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  private save(booking: PaymentBooking): void {
    this.state.set(booking);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(booking));
  }

  private restore(): PaymentBooking | null {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      const value: unknown = JSON.parse(raw);
      if (typeof value !== 'object' || value === null) return null;
      const booking = value as Partial<PaymentBooking>;
      if (typeof booking.bookingId !== 'string' || !booking.bookingId ||
          typeof booking.userId !== 'string' || !booking.userId ||
          typeof booking.amount !== 'number' || !Number.isFinite(booking.amount) ||
          booking.amount <= 0 ||
          (booking.paymentId !== undefined &&
            (typeof booking.paymentId !== 'string' || !booking.paymentId)) ||
          (booking.paymentMethod !== undefined &&
            !this.isPaymentMethod(booking.paymentMethod)) ||
          (booking.paymentStatus !== undefined &&
            !this.isPaymentStatus(booking.paymentStatus))) {
        return null;
      }
      return booking as PaymentBooking;
    } catch {
      return null;
    }
  }

  private isPaymentMethod(value: unknown): value is PaymentMethod {
    return value === 'CREDIT_CARD' ||
      value === 'DEBIT_CARD' ||
      value === 'UPI' ||
      value === 'WALLET' ||
      value === 'NET_BANKING';
  }

  private isPaymentStatus(value: unknown): value is PaymentStatus {
    return value === 'INITIATED' ||
      value === 'PROCESSING' ||
      value === 'SUCCESS' ||
      value === 'FAILED' ||
      value === 'REFUNDED' ||
      value === 'PARTIALLY_REFUNDED';
  }
}
