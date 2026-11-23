import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BookingService } from '../core/services/booking/booking.service';

@Component({
  selector: 'app-payment-success',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="payment-result">
      @if (confirmed()) {
        <h2>Booking confirmed</h2>
        <p>Booking reference: {{ bookingId }}</p>
        <a [routerLink]="['/tickets', bookingId]">View tickets</a>
      } @else if (error()) {
        <p role="alert">{{ error() }}</p>
      } @else {
        <p role="status">Checking booking status...</p>
      }
      <a routerLink="/base/dashboard">Return to dashboard</a>
    </main>
  `,
  styles: [`.payment-result { max-width: 32rem; margin: 2rem auto; padding: 2rem; }`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentSuccessComponent implements OnInit {
  private readonly bookingService = inject(BookingService);
  protected readonly bookingId = inject(ActivatedRoute).snapshot.paramMap.get('bookingId');
  protected readonly confirmed = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.bookingId) {
      this.error.set('Booking reference is missing.');
      return;
    }
    this.bookingService.getBooking(this.bookingId).subscribe({
      next: (booking) => {
        if (booking.bookingId === this.bookingId && booking.status === 'CONFIRMED') {
          this.confirmed.set(true);
        } else {
          this.error.set('This booking is not confirmed.');
        }
      },
      error: (error: unknown) => {
        console.error('Failed to check booking:', error);
        this.error.set('Unable to verify your booking. Please try again later.');
      },
    });
  }
}
