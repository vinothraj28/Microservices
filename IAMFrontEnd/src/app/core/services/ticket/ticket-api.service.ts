import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, finalize, shareReplay } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config.token';
import { TicketListResponse } from './ticket.models';

@Injectable({ providedIn: 'root' })
export class TicketApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly generationRequests = new Map<string, Observable<TicketListResponse>>();

  generateTickets(bookingId: string): Observable<TicketListResponse> {
    return defer(() => {
      const existing = this.generationRequests.get(bookingId);
      if (existing) return existing;

      const request = this.http.post<TicketListResponse>(
        this.config.ticket.generateUrl,
        { bookingId },
      ).pipe(
        finalize(() => this.generationRequests.delete(bookingId)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.generationRequests.set(bookingId, request);
      return request;
    });
  }

  getTicketsByBooking(bookingId: string): Observable<TicketListResponse> {
    return this.http.get<TicketListResponse>(
      `${this.config.ticket.byBookingUrl}/${encodeURIComponent(bookingId)}`,
    );
  }
}
