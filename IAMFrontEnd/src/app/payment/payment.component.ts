import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError, finalize, from, of, switchMap, throwError } from 'rxjs';
import { BookingService } from '../core/services/booking/booking.service';
import {
  PaymentDetails,
  PaymentMethod,
  PaymentResponse,
} from '../core/services/payment/payment.models';
import { PaymentStateService } from '../core/services/payment/payment-state.service';
import { PaymentService } from '../core/services/payment/payment.service';
import { TicketApiService } from '../core/services/ticket/ticket-api.service';

type PaymentStage = 'initiate' | 'process' | 'status' | 'confirm' | 'tickets';

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [ReactiveFormsModule, CurrencyPipe, RouterLink],
  templateUrl: './payment.component.html',
  styleUrl: './payment.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly paymentService = inject(PaymentService);
  private readonly bookingService = inject(BookingService);
  private readonly ticketApi = inject(TicketApiService);
  private stage: PaymentStage = 'initiate';
  protected readonly paymentState = inject(PaymentStateService);
  protected readonly retryMode = signal(
    this.route.snapshot.queryParamMap.get('retry') === 'true',
  );
  protected readonly paymentForm = new FormGroup({
    paymentMethod: new FormControl<PaymentMethod>('UPI', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    cardNumber: new FormControl('', { nonNullable: true }),
    cardHolderName: new FormControl('', { nonNullable: true }),
    expiryMonth: new FormControl('', { nonNullable: true }),
    expiryYear: new FormControl('', { nonNullable: true }),
    cvv: new FormControl('', { nonNullable: true }),
    upiId: new FormControl('', { nonNullable: true }),
    walletType: new FormControl('', { nonNullable: true }),
  });
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly bookingConfirmed = signal(false);

  ngOnInit(): void {
    const booking = this.paymentState.booking();
    if (!booking) {
      void this.router.navigate(['/base/show/list']);
      return;
    }

    if (booking.paymentMethod) {
      this.paymentForm.controls.paymentMethod.setValue(booking.paymentMethod);
    }
    this.updateMethodValidators(this.paymentForm.controls.paymentMethod.value);
    this.paymentForm.controls.paymentMethod.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((method) => this.updateMethodValidators(method));
  }

  protected submit(): void {
    const booking = this.paymentState.booking();
    if (!booking || this.loading()) {
      return;
    }

    const requiresDetails = !booking.paymentId || this.retryMode();
    if (requiresDetails && this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.notice.set(null);

    let payment$: Observable<PaymentResponse>;
    const paymentMethod = this.paymentForm.controls.paymentMethod.value;

    if (booking.paymentId) {
      if (this.retryMode()) {
        this.stage = 'process';
        payment$ = this.paymentService.processPayment({
          paymentId: booking.paymentId,
          paymentDetails: this.buildPaymentDetails(),
        });
      } else {
        this.stage = 'status';
        payment$ = this.paymentService.getPaymentStatus(booking.paymentId);
      }
    } else {
      this.stage = 'initiate';
      payment$ = this.paymentService.initiatePayment({
        bookingId: booking.bookingId,
        amount: booking.amount,
        paymentMethod,
      }).pipe(
        switchMap((payment) => {
          this.validatePayment(payment, 'initiate', booking.bookingId, paymentMethod);
          this.paymentState.setPayment(payment.paymentId, paymentMethod, payment.status);
          this.stage = payment.status === 'INITIATED' ? 'process' : this.stage;
          return payment.status === 'INITIATED'
            ? this.paymentService.processPayment({
                paymentId: payment.paymentId,
                paymentDetails: this.buildPaymentDetails(),
              })
            : this.handlePayment(payment, 'initiate');
        }),
      );
    }

    payment$.pipe(
      switchMap((payment) => {
        return this.stage === 'process'
          ? this.handlePayment(payment, 'process')
          : this.handlePayment(payment, 'status');
      }),
      catchError((cause: unknown) => {
        console.error('Payment flow failed:', cause);
        if (this.stage === 'process') {
          this.notice.set('The payment could not be completed. You can retry without creating another payment.');
          void this.router.navigate(['/base/booking/failure']);
        } else if (this.stage === 'confirm') {
          this.error.set(
            'Payment succeeded, but booking confirmation could not be completed. Check the payment status again; do not make another payment.',
          );
        } else if (this.stage === 'tickets') {
          this.error.set(
            'Your booking is confirmed, but the tickets page could not be opened. Open your tickets below; do not pay again.',
          );
        } else if (this.stage === 'initiate') {
          this.error.set('Unable to initiate the payment. Please try again.');
        } else {
          this.error.set('Unable to check the payment status. Please try again.');
        }
        return EMPTY;
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe();
  }

  private handlePayment(
    payment: PaymentResponse,
    source: 'initiate' | 'process' | 'status',
  ): Observable<never> {
    const booking = this.paymentState.booking();
    if (!booking) {
      return throwError(() => new Error('Payment booking context is missing.'));
    }

    const paymentMethod = source === 'initiate' ||
      source === 'process' ||
      !booking.paymentMethod
      ? this.paymentForm.controls.paymentMethod.value
      : booking.paymentMethod;
    this.validatePayment(payment, source, booking.bookingId, paymentMethod);
    this.paymentState.setPayment(payment.paymentId, paymentMethod, payment.status);

    if (payment.status === 'FAILED') {
      this.retryMode.set(false);
      void this.router.navigate(['/base/booking/failure']);
      return EMPTY;
    }

    if (payment.status === 'INITIATED' || payment.status === 'PROCESSING') {
      this.notice.set('Payment is pending. Check its status again before the booking expires.');
      return EMPTY;
    }

    if (payment.status !== 'SUCCESS') {
      return throwError(() => new Error(`Payment cannot be confirmed in status ${payment.status}.`));
    }

    this.notice.set('Payment succeeded. Confirming your booking...');
    this.stage = 'confirm';
    return this.bookingService.getBooking(booking.bookingId).pipe(
      switchMap((current) => {
        if (current.bookingId !== booking.bookingId) {
          return throwError(() => new Error('Invalid booking response.'));
        }
        if (current.status === 'CONFIRMED') return of(current);
        if (current.status !== 'PENDING') {
          return throwError(() => new Error(`Booking is ${current.status}.`));
        }
        return this.paymentService.confirmBooking(booking.bookingId, payment.paymentId);
      }),
      switchMap((confirmed) => {
        if (confirmed.bookingId !== booking.bookingId || confirmed.status !== 'CONFIRMED') {
          return throwError(() => new Error('Invalid booking confirmation response.'));
        }
        this.bookingConfirmed.set(true);
        this.stage = 'tickets';
        this.notice.set('Booking confirmed. Preparing your tickets...');
        return this.ticketApi.generateTickets(booking.bookingId).pipe(
          switchMap((response) => {
            if (!Array.isArray(response.tickets) || response.tickets.length === 0 ||
                response.tickets.some((ticket) => ticket.bookingId !== booking.bookingId)) {
              return throwError(() => new Error('Invalid ticket generation response.'));
            }
            return of(true);
          }),
          catchError((cause: unknown) => {
            console.error('Ticket generation failed:', cause);
            return of(false);
          }),
          switchMap((generated) => from(this.router.navigate(
            ['/tickets', booking.bookingId],
            generated ? {} : { queryParams: { generationFailed: '1' } },
          ))),
          switchMap((navigated) => {
            if (!navigated) {
              return throwError(() => new Error('Unable to open tickets page.'));
            }
            this.paymentState.clear();
            return EMPTY;
          }),
        );
      }),
    );
  }

  private validatePayment(
    payment: PaymentResponse,
    source: 'initiate' | 'process' | 'status',
    bookingId: string,
    paymentMethod: PaymentMethod,
  ): void {
    if (!payment.paymentId ||
        (source !== 'status' && payment.bookingId !== bookingId) ||
        (source === 'status' &&
          this.paymentState.booking()?.paymentId !== payment.paymentId)) {
      throw new Error('Invalid payment response.');
    }
    if (source !== 'status' &&
        payment.paymentMethod &&
        payment.paymentMethod !== paymentMethod) {
      throw new Error('Payment method in the response does not match the request.');
    }
  }

  private buildPaymentDetails(): PaymentDetails {
    const value = this.paymentForm.getRawValue();
    const isCard = value.paymentMethod === 'CREDIT_CARD' ||
      value.paymentMethod === 'DEBIT_CARD';

    return {
      cardNumber: isCard ? value.cardNumber.trim() : null,
      cardHolderName: isCard ? value.cardHolderName.trim() : null,
      expiryMonth: isCard ? value.expiryMonth : null,
      expiryYear: isCard ? value.expiryYear : null,
      cvv: isCard ? value.cvv.trim() : null,
      upiId: value.paymentMethod === 'UPI' ? value.upiId.trim() : null,
      walletType: value.paymentMethod === 'WALLET' ? value.walletType.trim() : null,
    };
  }

  private updateMethodValidators(method: PaymentMethod): void {
    const controls = [
      this.paymentForm.controls.cardNumber,
      this.paymentForm.controls.cardHolderName,
      this.paymentForm.controls.expiryMonth,
      this.paymentForm.controls.expiryYear,
      this.paymentForm.controls.cvv,
      this.paymentForm.controls.upiId,
      this.paymentForm.controls.walletType,
    ];
    controls.forEach((control) => control.setValidators([]));

    if (method === 'CREDIT_CARD' || method === 'DEBIT_CARD') {
      this.setValidators(this.paymentForm.controls.cardNumber, [
        Validators.required,
        Validators.pattern(/^\d{13,19}$/),
      ]);
      this.setValidators(this.paymentForm.controls.cardHolderName, [Validators.required]);
      this.setValidators(this.paymentForm.controls.expiryMonth, [
        Validators.required,
        Validators.pattern(/^(0[1-9]|1[0-2])$/),
      ]);
      this.setValidators(this.paymentForm.controls.expiryYear, [
        Validators.required,
        Validators.pattern(/^\d{4}$/),
      ]);
      this.setValidators(this.paymentForm.controls.cvv, [
        Validators.required,
        Validators.pattern(/^\d{3,4}$/),
      ]);
    } else if (method === 'UPI') {
      this.setValidators(this.paymentForm.controls.upiId, [
        Validators.required,
        Validators.pattern(/^[\w.-]+@[\w.-]+$/),
      ]);
    } else if (method === 'WALLET') {
      this.setValidators(this.paymentForm.controls.walletType, [Validators.required]);
    }

    controls.forEach((control) => control.updateValueAndValidity({ emitEvent: false }));
  }

  private setValidators(control: AbstractControl, validators: ValidatorFn[]): void {
    control.setValidators(validators);
  }
}
