import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config.token';
import { CreateBookingResponse } from '../booking/booking.service';
import {
  InitiatePaymentRequest,
  PaymentResponse,
  ProcessPaymentRequest,
} from './payment.models';

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  initiatePayment(request: InitiatePaymentRequest): Observable<PaymentResponse> {
    return this.http.post<PaymentResponse>(this.config.payment.initiateUrl, request);
  }

  processPayment(request: ProcessPaymentRequest): Observable<PaymentResponse> {
    return this.http.post<PaymentResponse>(this.config.payment.processUrl, request);
  }

  getPaymentStatus(paymentId: string): Observable<PaymentResponse> {
    return this.http.get<PaymentResponse>(
      `${this.config.payment.statusUrl}/${encodeURIComponent(paymentId)}`,
    );
  }

  confirmBooking(bookingId: string, paymentId: string): Observable<CreateBookingResponse> {
    return this.http.post<CreateBookingResponse>(this.config.booking.confirmUrl, {
      bookingId,
      paymentId,
    });
  }
}
