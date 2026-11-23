import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { APP_CONFIG } from '../core/config/app-config.token';
import { PaymentStateService } from '../core/services/payment/payment-state.service';
import { PaymentComponent } from './payment.component';

describe('PaymentComponent', () => {
  let fixture: ComponentFixture<PaymentComponent>;
  let http: HttpTestingController;
  let state: PaymentStateService;
  let router: jasmine.SpyObj<Router>;
  const booking = { bookingId: 'booking-1', userId: 'user-1', amount: 250 };
  const payment = {
    paymentId: 'payment-1',
    bookingId: 'booking-1',
    amount: 250,
    paymentMethod: 'UPI',
    status: 'SUCCESS',
    transactionId: 'transaction-1',
    message: 'Payment processed',
    paymentDate: '2026-01-01T00:00:00',
    createdAt: '2026-01-01T00:00:00',
  };

  function enterUpiId(): void {
    const input = fixture.nativeElement.querySelector(
      'input[formControlName="upiId"]',
    ) as HTMLInputElement;
    input.value = 'buyer@upi';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
  }

  beforeEach(async () => {
    sessionStorage.removeItem('pending_payment');
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    await TestBed.configureTestingModule({
      imports: [PaymentComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        {
          provide: APP_CONFIG,
          useValue: {
            booking: {
              createUrl: '/bookings',
              confirmUrl: '/bookings/confirm',
            },
            payment: {
              initiateUrl: '/payments',
              processUrl: '/payments/process',
              statusUrl: '/payments',
            },
            ticket: {
              generateUrl: '/tickets/generate',
              byBookingUrl: '/tickets/booking',
            },
          },
        },
      ],
    }).compileComponents();
    state = TestBed.inject(PaymentStateService);
    state.start(booking);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PaymentComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem('pending_payment');
  });

  it('initiates, processes, then keeps pending payments for status checks', () => {
    enterUpiId();
    submit();
    submit();

    const initiate = http.expectOne('/payments');
    expect(initiate.request.body).toEqual({
      bookingId: 'booking-1',
      amount: 250,
      paymentMethod: 'UPI',
    });
    initiate.flush({ ...payment, status: 'INITIATED' });

    const process = http.expectOne('/payments/process');
    expect(process.request.body).toEqual({
      paymentId: 'payment-1',
      paymentDetails: {
        cardNumber: null,
        cardHolderName: null,
        expiryMonth: null,
        expiryYear: null,
        cvv: null,
        upiId: 'buyer@upi',
        walletType: null,
      },
    });
    process.flush({ ...payment, status: 'PROCESSING' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Payment is pending');
    expect(state.booking()?.paymentId).toBe('payment-1');

    submit();
    http.expectOne('/payments/payment-1').flush({
      ...payment,
      status: 'PROCESSING',
    });
    http.expectNone('/bookings/confirm');
  });

  it('confirms before generating tickets and navigating to the ticket page', async () => {
    enterUpiId();
    submit();
    http.expectOne('/payments').flush({ ...payment, status: 'INITIATED' });
    http.expectOne('/payments/process').flush(payment);

    http.expectOne('/bookings/booking-1').flush({
      bookingId: 'booking-1',
      status: 'PENDING',
    });
    const confirmation = http.expectOne('/bookings/confirm');
    expect(confirmation.request.body).toEqual({
      bookingId: 'booking-1',
      paymentId: 'payment-1',
    });
    confirmation.flush({ bookingId: 'booking-1', status: 'CONFIRMED' });
    const generation = http.expectOne('/tickets/generate');
    expect(generation.request.body).toEqual({ bookingId: 'booking-1' });
    generation.flush({ tickets: [{ ticketId: 'ticket-1', bookingId: 'booking-1' }] });

    await fixture.whenStable();
    expect(router.navigate).toHaveBeenCalledWith([
      '/tickets', 'booking-1',
    ], {});
    expect(state.booking()).toBeNull();
  });

  it('retries confirmation from the persisted payment without making a second payment', async () => {
    enterUpiId();
    submit();
    http.expectOne('/payments').flush({ ...payment, status: 'INITIATED' });
    http.expectOne('/payments/process').flush(payment);
    http.expectOne('/bookings/booking-1').flush({
      bookingId: 'booking-1',
      status: 'PENDING',
    });
    http.expectOne('/bookings/confirm').flush('error', {
      status: 500,
      statusText: 'Error',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'do not make another payment',
    );

    submit();
    http.expectOne('/payments/payment-1').flush(payment);
    http.expectOne('/bookings/booking-1').flush({
      bookingId: 'booking-1',
      status: 'CONFIRMED',
    });
    http.expectNone('/bookings/confirm');
    http.expectOne('/tickets/generate').flush({
      tickets: [{ ticketId: 'ticket-1', bookingId: 'booking-1' }],
    });
    http.expectNone('/payments/process');
    await fixture.whenStable();

    expect(router.navigate).toHaveBeenCalledWith([
      '/tickets', 'booking-1',
    ], {});
  });

  it('opens ticket recovery without repeating payment when generation fails', async () => {
    enterUpiId();
    submit();
    http.expectOne('/payments').flush({ ...payment, status: 'INITIATED' });
    http.expectOne('/payments/process').flush(payment);
    http.expectOne('/bookings/booking-1').flush({ bookingId: 'booking-1', status: 'PENDING' });
    http.expectOne('/bookings/confirm').flush({ bookingId: 'booking-1', status: 'CONFIRMED' });
    http.expectOne('/tickets/generate').flush('error', { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(router.navigate).toHaveBeenCalledWith(
      ['/tickets', 'booking-1'],
      { queryParams: { generationFailed: '1' } },
    );
    expect(state.booking()).toBeNull();
  });

  it('does not confirm a failed payment and keeps its id for retry', () => {
    enterUpiId();
    submit();
    http.expectOne('/payments').flush({ ...payment, status: 'INITIATED' });
    http.expectOne('/payments/process').flush({
      ...payment,
      status: 'FAILED',
      message: 'Payment failed',
    });

    http.expectNone('/bookings/confirm');
    expect(router.navigate).toHaveBeenCalledWith(['/base/booking/failure']);
    expect(state.booking()?.paymentId).toBe('payment-1');
  });

  it('rejects a payment response for a different booking', () => {
    enterUpiId();
    submit();
    http.expectOne('/payments').flush({
      ...payment,
      status: 'INITIATED',
      bookingId: 'other-booking',
    });

    http.expectNone('/payments/process');
    http.expectNone('/bookings/confirm');
    expect(state.booking()?.paymentId).toBeUndefined();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'Unable to initiate the payment',
    );
  });
});
