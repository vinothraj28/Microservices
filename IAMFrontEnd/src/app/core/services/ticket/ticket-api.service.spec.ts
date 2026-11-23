import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '../../config/app-config.token';
import { TicketApiService } from './ticket-api.service';

describe('TicketApiService', () => {
  let service: TicketApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: { ticket: { generateUrl: '/tickets/generate', byBookingUrl: '/tickets/booking' } },
        },
      ],
    });
    service = TestBed.inject(TicketApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shares an in-flight generation request and allows a later retry', () => {
    let responses = 0;
    service.generateTickets('booking-1').subscribe(() => responses++);
    service.generateTickets('booking-1').subscribe(() => responses++);
    const request = http.expectOne('/tickets/generate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ bookingId: 'booking-1' });
    request.flush({ tickets: [] });
    expect(responses).toBe(2);

    service.generateTickets('booking-1').subscribe();
    http.expectOne('/tickets/generate').flush({ tickets: [] });
  });

  it('encodes the booking ID in the listing URL', () => {
    service.getTicketsByBooking('booking/1').subscribe();
    const request = http.expectOne('/tickets/booking/booking%2F1');
    expect(request.request.method).toBe('GET');
    request.flush({ tickets: [] });
  });
});
