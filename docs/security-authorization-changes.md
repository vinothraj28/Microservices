# Backend Authorization Hardening

## 1. Why These Changes Were Needed

Previously, authentication proved that a caller had logged in, but it did not
prove that the caller owned the resource being accessed.

For example:

```text
Authenticated user B
        |
        +-- PUT /api/v1/theaters/{theater-owned-by-user-A}
        |
        +-- old result: update was allowed
        +-- new result: HTTP 403 Forbidden
```

The same problem existed for screens, shows, bookings, payments, tickets, and
seat locks. The changes below add two separate security layers:

1. **Authentication:** Is the caller a real user with a valid access token?
2. **Authorization:** Does that user own the requested resource?

Authentication alone is no longer treated as permission to change or read
another user's data.

## 2. Security Goals

The new backend rules are:

| Resource or operation | New rule |
|---|---|
| Create theater | The authenticated user becomes the owner. |
| Update/delete theater | Only the theater owner is allowed. |
| Add/update screen | Only the owner of the parent theater is allowed. |
| Create show | Only an owner of the selected screen's theater is allowed. |
| Update show | Only the owner of the show's theater is allowed. |
| Lock seats | The authenticated user is stored as the seat-lock owner. |
| Unlock seats | Only the seat-lock owner is allowed. |
| Create/list bookings | The user ID comes from the verified token. |
| Read/confirm/cancel booking | Only the booking owner is allowed. |
| Initiate/process/verify/refund/view payment | Only the related booking owner is allowed. |
| Generate/read/list/cancel tickets | Only the related booking owner is allowed. |
| Verify a ticket QR code | Requires an authenticated caller, but returns validity rather than private ticket details. |
| Catalog reads | Existing public read behavior remains unchanged where already public. |

These checks are performed in the Movie Service. Gateway checks improve the
external HTTP boundary, but they are not the only authorization boundary.

## 3. End-to-End Request Flow

The user identity now travels through the system as follows:

```text
Angular
  |
  | Authorization: Bearer <access-token>
  v
Gateway JWTFilter
  |
  | validates signature, issuer, audience, expiration, and token type
  | extracts subject as userId
  v
Gateway Controller
  |
  | uses GatewayPrincipal.accessToken()
  v
Gateway gRPC Client
  |
  | adds gRPC metadata: authorization: Bearer <access-token>
  v
Movie gRPC Authentication Interceptor
  |
  | validates the same signed token again
  | creates AuthenticatedUser(userId, roles)
  v
Movie gRPC Service
  |
  | calls ResourceAuthorizationService
  v
Database
```

### Why is the token validated twice?

Gateway protects the public HTTP API. Movie Service independently protects its
gRPC API. This prevents a caller that can reach the Movie gRPC port from
bypassing Gateway authorization.

### Why is a token sent instead of a custom `userId` header?

A plain `userId` header can be forged. The JWT is signed by the trusted identity
provider and contains the authoritative subject.

## 4. New Authorization Components

### 4.1 Gateway gRPC authentication helper

**Added file:**

`gateway/gateway/src/main/java/com/microservices/gateway/security/GrpcAuthentication.java`

**What it adds:**

- A single `GrpcAuthentication.authenticated(stub, accessToken)` helper.
- The helper creates gRPC metadata named `authorization`.
- It attaches `Bearer <access-token>` to each protected gRPC call.
- It rejects empty tokens before making a call.

**Why it is needed:**

Every Gateway gRPC client would otherwise duplicate metadata code. Centralizing
the helper also prevents some protected operations from accidentally omitting
the actor identity.

### 4.2 Verified Movie Service actor

**Added file:**

`movie/movie/src/main/java/com/microservices/movie/security/AuthenticatedUser.java`

**What it adds:**

- A `AuthenticatedUser(userId, roles)` value.
- A gRPC `Context.Key` used during one RPC call.
- `AuthenticatedUser.require()`, which fails if the current call has not passed
  authentication.

**Why it is needed:**

Business and authorization code should consume a verified identity from the
security layer, not read an arbitrary user ID from the protobuf request.

### 4.3 Movie Service JWT interceptor

**Added file:**

`movie/movie/src/main/java/com/microservices/movie/security/GrpcAuthenticationInterceptor.java`

**What it adds:**

- A global gRPC server interceptor.
- JWT signature verification using `JWT_SECRET`.
- Issuer and audience validation.
- Expiration and refresh-token rejection.
- UUID validation of the JWT subject.
- Safe role-claim conversion into a string list.
- A `GrpcAuthenticationInterceptor` context containing the verified actor.
- `UNAUTHENTICATED` responses for missing or invalid tokens.

Protected RPC groups include:

- Theater create, update, delete, add-screen, and update-screen.
- Show create and update.
- Seat lock and unlock.
- Booking operations.
- Payment operations.
- Ticket operations.

**Why it is needed:**

Without independent Movie Service authentication, a direct gRPC request could
bypass Gateway authentication and invoke resource services without an actor.

### 4.4 Central ownership policy

**Added file:**

`movie/movie/src/main/java/com/microservices/movie/security/ResourceAuthorizationService.java`

**What it adds:**

One reusable policy service with checks for:

- `requireTheaterOwner(theaterId)`
- `requireShowOwner(showId)`
- `requireBookingOwner(bookingId)`
- `requirePaymentOwner(paymentId)`
- `requireTicketOwner(ticketId)`
- `requireSeatLockOwner(lockId)`

Each method:

1. Loads the resource.
2. Finds the resource owner.
3. Reads the authenticated actor from gRPC context.
4. Allows the operation when both UUIDs are equal.
5. Logs a denial without logging tokens or sensitive resource details.
6. Throws `AuthorizationException` when access must be denied.

Show ownership is derived from:

```text
Show -> Screen -> Theater -> ownerId
```

Payment and ticket ownership are derived through their booking:

```text
Payment -> Booking -> userId
Ticket  -> Booking -> userId
```

**Why it is needed:**

Centralized ownership logic keeps all gRPC services on the same policy and
prevents individual endpoints from implementing inconsistent checks.

### 4.5 Authorization exception

**Added file:**

`movie/movie/src/main/java/com/microservices/movie/exceptions/AuthorizationException.java`

**What it adds:**

A domain-specific exception for valid users who do not own a resource.

**Why it is needed:**

Ownership failure is not an internal server error. It is translated to gRPC
`PERMISSION_DENIED`, which Gateway then returns as HTTP 403.

## 5. Ownership Data Added to Theater

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/models/entities/Theater.java`

**Code added:**

```java
@Index(name = "idx_theater_owner", columnList = "ownerId")
```

```java
@Column(nullable = true)
private UUID ownerId;
```

### Meaning

- `ownerId` is the Profile Service user UUID that created the theater.
- Screens do not receive a separate owner. They inherit ownership from their
  theater.
- Shows do not receive a separate owner. They inherit ownership through
  `Show -> Screen -> Theater`.
- The owner is assigned from the JWT subject and is never accepted from request
  data.
- Updating a theater does not change its owner.

### Why `nullable = true`?

Existing databases may already contain theaters created before ownership was
stored. A nullable column lets Hibernate add the new field without immediately
failing startup.

Security remains fail-closed: a theater with no owner cannot be modified until
an administrator assigns the correct owner.

## 6. Movie Service gRPC Changes

### 6.1 Theater and screen authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/TheaterGrpcService.java`

**Changes:**

| Operation | Code behavior added |
|---|---|
| Create theater | Sets `theater.ownerId` from `authorization.actor().userId()`. |
| Update theater | Calls `requireTheaterOwner(theaterId)` before updating. |
| Delete theater | Calls `requireTheaterOwner(theaterId)` before deleting. |
| Add screen | Calls `requireTheaterOwner(theaterId)` before creating the screen. |
| Update screen | Calls `requireTheaterOwner(theaterId)` before changing the screen. |
| Ownership error | Returns gRPC `PERMISSION_DENIED`. |

**Security result:**

Guessing another theater ID no longer allows a user to modify the theater,
delete it, or add a screen beneath it.

### 6.2 Show authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/ShowGrpcService.java`

**Changes:**

- Before creating a show, the service checks ownership of the requested theater.
- Before updating a show, the service resolves the existing show and checks
  ownership through its screen and theater.
- Authorization failures return gRPC `PERMISSION_DENIED`.

**Security result:**

A user cannot schedule a show on another user's screen or update another
theater's existing show.

### 6.3 Booking authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/BookingGrpcService.java`

**Changes:**

| Operation | Ownership behavior |
|---|---|
| Create booking | Ignores the protobuf `userId` and uses the JWT subject. |
| List bookings | Ignores the requested `userId` and lists only the actor's bookings. |
| Get booking | Requires booking ownership. |
| Confirm booking | Requires booking ownership. |
| Cancel booking | Requires booking ownership. |

**Security result:**

A user cannot inspect, confirm, or cancel another user's booking even if the
booking UUID is known.

### 6.4 Seat-lock authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/SeatGrpcService.java`

**Changes:**

- Lock-seat operations ignore a client-provided user ID and use the JWT subject.
- Unlock-seat operations verify that the actor owns the seat lock.
- The verified actor ID is passed to `SeatLockService.unlockSeats`.

**Security result:**

A user cannot create locks in another user's name or release another user's
temporary lock.

### 6.5 Payment authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/PaymentGrpcService.java`

**Changes:**

- Payment initiation checks ownership of the target booking.
- Process, verify, refund, and status checks load the payment and verify its
  booking owner.
- Ownership failures return `PERMISSION_DENIED`.

**Security result:**

Payment status, processing, and refunds are unavailable to users who do not own
the associated booking.

### 6.6 Ticket authorization

**Modified file:**

`movie/movie/src/main/java/com/microservices/movie/services/grpcServices/TicketGrpcService.java`

**Changes:**

- Ticket generation checks ownership of the booking.
- Ticket details require ownership of the ticket through its booking.
- Listing tickets by booking requires booking ownership.
- Cancelling tickets requires booking ownership.

**Security result:**

A user cannot view another user's ticket, ticket QR code, seat assignment, or
ticket list.

## 7. Gateway Changes

### 7.1 `GatewayPrincipal`

**Modified file:**

`gateway/gateway/src/main/java/com/microservices/gateway/filters/JWTFilter.java`

**Changes:**

- `GatewayPrincipal` now stores:
  - `userId`
  - `email`
  - the validated `accessToken`
- `toString()` prints only the user ID and email, not the token.
- Public bypass logic now permits only GET requests for the movie catalog.
- Movie POST, PUT, and DELETE requests are no longer treated as public.

**Why it is needed:**

Controllers need the validated token to forward identity securely to Movie
Service, while logging must not accidentally expose that token.

### 7.2 HTTP security rules

**Modified file:**

`gateway/gateway/src/main/java/com/microservices/gateway/configurations/SecurityConfig.java`

**Changes:**

- Removed anonymous permission for movie POST.
- Removed anonymous permission for movie PUT.
- Removed anonymous permission for movie DELETE.
- Kept movie GET access public where previously intended.

**Why it is needed:**

Spring Security now blocks anonymous state-changing calls before they reach a
controller.

### 7.3 Protected REST controllers

The following controllers now read the authenticated principal and pass its
validated access token to the gRPC client:

- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/TheaterController.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/ShowController.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/BookingController.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/SeatController.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/PaymentController.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/controllers/TicketController.java`

**Affected controller behavior:**

| Controller | Operations that now propagate identity |
|---|---|
| Theater | Create, update, delete, add screen, update screen |
| Show | Create, update |
| Booking | Create, get, list, confirm, cancel |
| Seat | Lock, unlock |
| Payment | Initiate, process, verify, refund, status |
| Ticket | Generate, get, verify, list, cancel |

**Why it is needed:**

If Gateway dropped the identity at the controller boundary, Movie Service could
not determine whether the actor owned the target resource.

### 7.4 Protected Gateway gRPC clients

The following services now attach the validated token to Movie Service calls:

- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/TheaterGRPCService.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/ShowGRPCService.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/BookingGRPCService.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/SeatGRPCService.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/PaymentGRPCService.java`
- `gateway/gateway/src/main/java/com/microservices/gateway/services/gRPCServices/TicketGRPCService.java`

They call:

```java
GrpcAuthentication.authenticated(stub, accessToken)
```

before the protected RPC method.

They also preserve `StatusRuntimeException` instead of converting all gRPC
failures into generic runtime exceptions.

**Why it is needed:**

Preserving the original gRPC status allows Gateway to return the correct HTTP
status and prevents authorization failures from appearing as HTTP 500.

### 7.5 Correct HTTP error mapping

**Modified file:**

`gateway/gateway/src/main/java/com/microservices/gateway/controllers/GlobalExceptionController.java`

**Added mappings:**

| gRPC status | HTTP response | Meaning |
|---|---:|---|
| `UNAUTHENTICATED` | 401 | Token is missing, invalid, or expired. |
| `PERMISSION_DENIED` | 403 | User is valid but does not own the resource. |

Existing mappings remain responsible for invalid input, missing resources,
conflicts, unavailable services, and timeouts.

## 8. JWT Audience Correction

**Modified file:**

`movie/movie/src/main/resources/application.yml`

**Changed from:**

```yaml
audience: movie-service
```

**Changed to:**

```yaml
audience: profile-service
```

Profile Service issues its access tokens with the `profile-service` audience.
The old Movie Service audience did not match those real tokens.

Without this correction, correctly forwarded access tokens would fail
independent Movie Service validation.

## 9. Frontend Impact

No Angular request DTO or endpoint shape had to change.

The frontend should continue to:

1. Send the Bearer token through its HTTP interceptor.
2. Not send a trusted `userId`; the backend derives it from the token.
3. Display a login/session action for HTTP 401.
4. Display an access-denied message for HTTP 403.
5. Hide edit/delete controls where ownership is known only as a UX improvement.

Frontend route guards and hidden buttons are not authorization. A user can
bypass JavaScript or call the API directly, so the backend ownership checks
remain mandatory.

## 10. Security Test Added

**Added file:**

`movie/movie/src/test/java/com/microservices/movie/security/ResourceAuthorizationServiceTest.java`

The test suite verifies:

- The actual theater owner is allowed.
- A different user cannot update the theater.
- A show attached to another user's theater is denied.
- Another user cannot read a booking.
- A legacy theater with no owner is denied instead of being adopted by the first
  caller.

**Modified file:**

`movie/movie/src/test/java/com/microservices/movie/MovieApplicationTests.java`

The context test now supplies a synthetic test-only `jwt.secret` so the global
gRPC authentication interceptor can initialize without a real deployment
secret.

## 11. Validation Performed

```text
Movie tests:   6 run, 0 failures, 0 errors
Gateway tests: 11 run, 0 failures, 0 errors
Movie Maven build: BUILD SUCCESS
Gateway Maven build: BUILD SUCCESS
Git whitespace check: passed
```

## 12. Legacy Database Migration

Hibernate can add the new nullable `owner_id` column, but it cannot know who
owns historical theaters.

Before legacy theater management is enabled:

1. Identify each theater's correct Profile user UUID from trusted operational
   records.
2. Backfill `theaters.owner_id`.
3. Verify that no active theater has a null owner.
4. Consider a reviewed migration to make `owner_id` non-null.
5. Consider an application-level ownership-transfer process if administrative
   reassignment is required.

Do not automatically assign an owner based on:

- The first seller in the database.
- The next logged-in user.
- A request-body field.
- A theater or screen ID pattern.

## 13. Remaining Production Hardening

The implemented changes close the requested access-control vulnerabilities, but
production deployment should also include:

1. Private networking or network policy for gRPC endpoints.
2. TLS or mTLS between Gateway and Movie Service.
3. A secret manager for `JWT_SECRET`.
4. Integration tests with real signed tokens and an in-process gRPC server.
5. Structured audit events for successful and denied management operations.
6. Rate limiting for repeated 401/403 responses.
7. Optimistic locking or row locking if ownership or management data can be
   changed concurrently.
8. A reviewed seller-role policy if theater management should be limited to
   users with the `SELLER` role.
