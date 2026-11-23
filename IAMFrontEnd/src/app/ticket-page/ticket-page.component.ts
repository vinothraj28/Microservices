import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize, of, switchMap, throwError } from 'rxjs';
import { TicketApiService } from '../core/services/ticket/ticket-api.service';
import { TicketResponseDTO } from '../core/services/ticket/ticket.models';

@Component({
  selector: 'app-ticket-page',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './ticket-page.component.html',
  styleUrl: './ticket-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly ticketApi = inject(TicketApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly bookingId = this.route.snapshot.paramMap.get('bookingId') ?? '';
  protected readonly tickets = signal<TicketResponseDTO[]>([]);
  protected readonly loading = signal(false);
  protected readonly downloading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly downloadError = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.bookingId) {
      this.error.set('Booking reference is missing.');
      return;
    }
    this.loadTickets(this.route.snapshot.queryParamMap.get('generationFailed') !== '1');
  }

  protected retry(): void {
    this.loadTickets(true);
  }

  protected seatLabel(ticket: TicketResponseDTO): string {
    return ticket.seat?.rowName && ticket.seat.seatNumber != null
      ? `${ticket.seat.rowName}${ticket.seat.seatNumber}`
      : ticket.seatId;
  }

  protected async downloadPdf(): Promise<void> {
    if (this.downloading() || this.tickets().length === 0) return;
    this.downloading.set(true);
    this.downloadError.set(null);

    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF();
      this.tickets().forEach((ticket, index) => {
        if (index > 0) pdf.addPage();

        pdf.setFontSize(18);
        pdf.text('Movie ticket', 20, 20);
        pdf.setFontSize(11);
        let y = 33;
        const addLine = (label: string, value: string): void => {
          const lines: string[] = pdf.splitTextToSize(`${label}: ${value}`, 170);
          pdf.text(lines, 20, y);
          y += lines.length * 6 + 2;
        };

        addLine('Booking ID', ticket.bookingId);
        addLine('Ticket ID', ticket.ticketId);
        addLine('Seat', this.seatLabel(ticket));
        if (this.seatLabel(ticket) !== ticket.seatId) addLine('Seat ID', ticket.seatId);
        if (ticket.show?.movie?.title) addLine('Movie', ticket.show.movie.title);
        if (ticket.show?.showDateTime) addLine('Show time', ticket.show.showDateTime);
        addLine('Price', `INR ${ticket.price.toFixed(2)}`);
        addLine('Status', ticket.status);
        if (ticket.issuedAt) addLine('Issued', ticket.issuedAt);
        if (!ticket.qrCode) throw new Error('Ticket QR code is missing.');
        if (y + 60 > pdf.internal.pageSize.getHeight() - 15) {
          throw new Error('Ticket details do not fit on the PDF page.');
        }
        pdf.addImage(`data:image/png;base64,${ticket.qrCode}`, 'PNG', 20, y + 3, 55, 55);
      });

      const safeBookingId = this.bookingId.replace(/[\\/:*?"<>|]/g, '_');
      pdf.save(`tickets-${safeBookingId}.pdf`);
    } catch (cause: unknown) {
      console.error('Ticket PDF download failed:', cause);
      this.downloadError.set('Unable to create the ticket PDF. Please try again or contact support.');
    } finally {
      this.downloading.set(false);
    }
  }

  private loadTickets(allowGeneration: boolean): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);

    this.ticketApi.getTicketsByBooking(this.bookingId).pipe(
      switchMap((response) => {
        if (!Array.isArray(response.tickets)) {
          return throwError(() => new Error('Invalid ticket list response.'));
        }
        if (response.tickets.length > 0) return of(response);
        if (!allowGeneration) {
          return throwError(() => new Error('Ticket generation did not complete.'));
        }
        return this.ticketApi.generateTickets(this.bookingId);
      }),
      switchMap((response) => {
        if (!Array.isArray(response.tickets) || response.tickets.length === 0 ||
            response.tickets.some((ticket) => ticket.bookingId !== this.bookingId)) {
          return throwError(() => new Error('Invalid or empty ticket response.'));
        }
        return of(response.tickets);
      }),
      catchError((cause: unknown) => {
        console.error('Unable to load tickets:', cause);
        this.error.set('Unable to load your tickets. Your booking may already be confirmed; retry or contact support. Do not pay again.');
        return EMPTY;
      }),
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((tickets) => this.tickets.set(tickets));
  }
}
