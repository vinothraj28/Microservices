# IAMFrontEnd

Angular 19 frontend for authentication and user-facing flows in the microservices platform.

## Local development

```bash
npm ci
npm start
```

App URL: `http://localhost:4200`

The app loads `public/app-config.json` on localhost and `public/app-config.production.json` on non-localhost hosts.

## Build and test

```bash
npm run build
npm test
```

## Backend dependency

This frontend is intended to work with the gateway service at `http://localhost:8080`.

## Booking payment flow

The payment page uses the configured gateway URLs: `POST /api/v1/payments`,
`POST /api/v1/payments/process`, `GET /api/v1/payments/{paymentId}`, and
`POST /api/v1/bookings/confirm`. Initiation requires `bookingId`, `amount`,
`paymentMethod`, and `userId`. Processing uses `paymentId` plus
method-specific `paymentDetails`; confirmation uses `bookingId` and
`paymentId`.

The page persists the payment ID in session storage, confirms only after a
`SUCCESS` response, and offers status checks while payment is pending. Failed
payments retain their ID so the user can retry without initiating another
payment.

Pending booking and payment identifiers are kept in session storage for refresh
and confirmation recovery. Failed payments are not automatically cancelled or
recharged; the current backend returns the existing payment for a booking.

## Tickets

After confirmation, the frontend requests ticket generation and opens
`/tickets/:bookingId`. The ticket page loads existing tickets or generates
them if none exist, displays their QR codes, and downloads a PDF with one page
per ticket. If generation fails after confirmation, the page first checks for
existing tickets and offers a retry; users should not pay again.

Ticket API URLs are configured through `ticket.generateUrl` and
`ticket.byBookingUrl` in the runtime app configuration.

For full-system setup, see the repository root `README.md`.
