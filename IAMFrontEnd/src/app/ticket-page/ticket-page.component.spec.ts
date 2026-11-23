import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { APP_CONFIG } from '../core/config/app-config.token';
import { TicketPageComponent } from './ticket-page.component';

describe('TicketPageComponent', () => {
  let fixture: ComponentFixture<TicketPageComponent>;
  let http: HttpTestingController;
  let route: { snapshot: { paramMap: ReturnType<typeof convertToParamMap>; queryParamMap: ReturnType<typeof convertToParamMap> } };
  const ticket = {
    ticketId: 'ticket-1',
    bookingId: 'booking-1',
    seatId: 'seat-1',
    qrCode: 'aGVsbG8=',
    status: 'ISSUED',
    price: 250,
    issuedAt: null,
    usedAt: null,
  };

  beforeEach(async () => {
    route = {
      snapshot: {
        paramMap: convertToParamMap({ bookingId: 'booking-1' }),
        queryParamMap: convertToParamMap({}),
      },
    };
    await TestBed.configureTestingModule({
      imports: [TicketPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        {
          provide: APP_CONFIG,
          useValue: { ticket: { generateUrl: '/tickets/generate', byBookingUrl: '/tickets/booking' } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TicketPageComponent);
  });

  afterEach(() => http.verify());

  it('renders existing tickets without generating again', () => {
    fixture.detectChanges();
    http.expectOne('/tickets/booking/booking-1').flush({ tickets: [ticket] });
    fixture.detectChanges();

    http.expectNone('/tickets/generate');
    expect(fixture.nativeElement.textContent).toContain('seat-1');
    expect(fixture.nativeElement.textContent).toContain('ISSUED');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src'))
      .toBe('data:image/png;base64,aGVsbG8=');
  });

  it('generates once when the ticket list is empty', () => {
    fixture.detectChanges();
    http.expectOne('/tickets/booking/booking-1').flush({ tickets: [] });
    const request = http.expectOne('/tickets/generate');
    expect(request.request.body).toEqual({ bookingId: 'booking-1' });
    request.flush({ tickets: [ticket] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ticket-1');
  });

  it('checks for tickets before a manual retry after generation failed', () => {
    route.snapshot.queryParamMap = convertToParamMap({ generationFailed: '1' });
    fixture.detectChanges();
    http.expectOne('/tickets/booking/booking-1').flush({ tickets: [] });
    http.expectNone('/tickets/generate');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Do not pay again');

    const retry = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    retry.click();
    retry.click();
    http.expectOne('/tickets/booking/booking-1').flush({ tickets: [ticket] });
    http.expectNone('/tickets/generate');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ticket-1');
  });

  it('does not generate when loading the ticket list fails', () => {
    fixture.detectChanges();
    http.expectOne('/tickets/booking/booking-1').flush('error', {
      status: 500,
      statusText: 'Error',
    });
    http.expectNone('/tickets/generate');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Unable to load your tickets');
  });
});
