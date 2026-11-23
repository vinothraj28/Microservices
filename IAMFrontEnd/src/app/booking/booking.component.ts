import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { BookingStateService } from '../core/services/booking/booking-state.service';
import {
  BookingService,
  CreateBookingRequest,
} from '../core/services/booking/booking.service';
import { AuthSessionService } from '../core/services/auth/auth-session.service';
import { ToastService } from '../core/services/toast/toast.service';
import { PaymentStateService } from '../core/services/payment/payment-state.service';

type BookingForm = {
  email: FormControl<string>;
  phone: FormControl<string>;
};

@Component({
  selector: 'app-booking',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './booking.component.html',
  styleUrl: './booking.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookingComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly authSession = inject(AuthSessionService);
  private readonly bookingService = inject(BookingService);
  private readonly paymentState = inject(PaymentStateService);
  protected readonly bookingState = inject(BookingStateService);

  private readonly lockId = signal<string | undefined>(undefined);

  protected readonly isSubmitting = signal(false);
  protected readonly isLocking = signal(false);
  protected readonly bookingCreated = signal(false);
  protected readonly submitError = signal<string | null>(null);

  protected readonly bookingForm = new FormGroup<BookingForm>({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d{10}$/)],
    }),
  });

  ngOnInit(): void {
    if (!this.bookingState.hasSelection()) {
      this.toastService.setToast('Please select seats first', 'error');
      this.router.navigate(['/base/show/list']);
      return;
    }

    const claims = this.readClaims();
    this.bookingForm.controls.email.setValue(String(claims['email'] ?? ''));
    this.isLocking.set(true);

    this.bookingService
      .lockSeat({
        showId: this.bookingState.showId(),
        seatIds: this.bookingState.seatIds(),
      })
      .subscribe({
        next: (response) => {
          this.isLocking.set(false);
          if (!response.success) {
            this.toastService.setToast(
              `Failed to lock seats: ${response.message}`,
              'error',
            );
            this.router.navigate([
              '/base/show',
              this.bookingState.showId(),
              'seats',
            ]);
            return;
          }

          this.lockId.set(response.lockId);
          this.toastService.setToast('Seats locked successfully!', 'success');
        },
        error: (error: unknown) => {
          this.isLocking.set(false);
          console.error('Failed to lock seats:', error);
          let message = 'Could not confirm the seat lock. Please check availability before trying again.';
          if (error instanceof HttpErrorResponse) {
            switch (error.status) {
              case 400:
                message = 'The seat selection is invalid. Please select your seats again.';
                break;
              case 404:
                message = 'The show was not found. Please select another show.';
                break;
              case 409:
                message = 'The seat selection could not be locked. Please select your seats again.';
                break;
            }
          }
          this.toastService.setToast(message, 'error');
          this.router.navigate([
            '/base/show',
            this.bookingState.showId(),
            'seats',
          ]);
        },
      });
  }

  protected async submitForm(): Promise<void> {
    if (this.isSubmitting() || this.isLocking() || this.bookingCreated()) {
      return;
    }
    if (this.bookingForm.invalid) {
      this.bookingForm.markAllAsTouched();
      return;
    }

    const showId = this.bookingState.showId();
    const seatIds = this.bookingState.seatIds();
    const lockId = this.lockId();

    if (!showId || seatIds.length === 0 || !lockId) {
      this.submitError.set(
        'Booking details are not ready. Please return to seat selection and try again.',
      );
      return;
    }

    const { email, phone } = this.bookingForm.getRawValue();
    const request: CreateBookingRequest = {
      showId,
      seatIds,
      email,
      ...(phone ? { phone } : {}),
      lockId,
    };

    this.isSubmitting.set(true);
    this.submitError.set(null);

    try {
      const booking = await firstValueFrom(this.bookingService.createBooking(request));
      this.bookingCreated.set(true);
      if (!booking.bookingId || booking.status !== 'PENDING' ||
          !booking.userId || !Number.isFinite(booking.totalAmount) || booking.totalAmount <= 0) {
        this.submitError.set(
          'The booking was created, but its payment details are invalid. Contact support before trying again.',
        );
        return;
      }
      this.paymentState.start({
        bookingId: booking.bookingId,
        userId: booking.userId,
        amount: booking.totalAmount,
      });
      this.bookingState.clear();
      if (!await this.router.navigate(['/base/payment'])) {
        this.submitError.set('Booking created, but the payment page could not be opened.');
      }
    } catch (error) {
      console.error('Booking or payment navigation failed:', error);
      const message = this.bookingCreated()
        ? 'Booking created, but payment could not be opened. Contact support before trying again.'
        : 'Failed to create booking. Please try again.';
      this.submitError.set(message);
      this.toastService.setToast(
        message,
        'error',
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected goBack(): void {
    this.router.navigate(['/base/show', this.bookingState.showId(), 'seats']);
  }

  private readClaims(): Record<string, unknown> {
    const token = this.authSession.getAccessToken();
    if (!token) {
      return {};
    }
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(payload)) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
}
