package com.microservices.movie.security;

import io.grpc.Context;
import io.grpc.Contexts;
import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import net.devh.boot.grpc.server.interceptor.GrpcGlobalServerInterceptor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Component
@GrpcGlobalServerInterceptor
public class GrpcAuthenticationInterceptor implements ServerInterceptor {

    private static final Metadata.Key<String> AUTHORIZATION =
            Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER);
    private static final Set<String> PROTECTED_METHODS = Set.of(
            "movie.TheaterService/CreateTheater",
            "movie.TheaterService/UpdateTheater",
            "movie.TheaterService/DeleteTheater",
            "movie.TheaterService/AddScreen",
            "movie.TheaterService/UpdateScreen",
            "movie.ShowService/CreateShow",
            "movie.ShowService/UpdateShow",
            "movie.SeatService/LockSeats",
            "movie.SeatService/UnlockSeats",
            "movie.BookingService/CreateBooking",
            "movie.BookingService/ConfirmBooking",
            "movie.BookingService/CancelBooking",
            "movie.BookingService/GetBooking",
            "movie.BookingService/ListUserBookings",
            "movie.PaymentService/InitiatePayment",
            "movie.PaymentService/ProcessPayment",
            "movie.PaymentService/VerifyPayment",
            "movie.PaymentService/ProcessRefund",
            "movie.PaymentService/GetPaymentStatus",
            "movie.TicketService/GenerateTickets",
            "movie.TicketService/GetTicket",
            "movie.TicketService/VerifyTicket",
            "movie.TicketService/ListTicketsByBooking",
            "movie.TicketService/CancelTickets"
    );

    private final SecretKey key;
    private final String issuer;
    private final String audience;

    public GrpcAuthenticationInterceptor(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.issuer}") String issuer,
            @Value("${jwt.audience}") String audience
    ) {
        this.key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
        this.issuer = issuer;
        this.audience = audience;
    }

    @Override
    public <ReqT, RespT> ServerCall.Listener<ReqT> interceptCall(
            ServerCall<ReqT, RespT> call,
            Metadata headers,
            ServerCallHandler<ReqT, RespT> next
    ) {
        String method = call.getMethodDescriptor().getFullMethodName();
        if (!PROTECTED_METHODS.contains(method)) {
            return next.startCall(call, headers);
        }

        String authorization = headers.get(AUTHORIZATION);
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            call.close(Status.UNAUTHENTICATED.withDescription("Bearer token required"), new Metadata());
            return new ServerCall.Listener<>() { };
        }

        try {
            Claims claims = Jwts.parser()
                    .requireIssuer(issuer)
                    .requireAudience(audience)
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(authorization.substring(7))
                    .getPayload();

            Date expiration = claims.getExpiration();
            if (expiration == null || !expiration.after(new Date()) || claims.containsKey("type")) {
                throw new JwtException("Access token is invalid or expired");
            }

            UUID userId = UUID.fromString(claims.getSubject());
            List<String> roles = parseRoles(claims.get("roles"));
            Context context = Context.current().withValue(
                    AuthenticatedUser.CONTEXT_KEY,
                    new AuthenticatedUser(userId, roles)
            );
            return Contexts.interceptCall(context, call, headers, next);
        } catch (JwtException | IllegalArgumentException ex) {
            call.close(Status.UNAUTHENTICATED.withDescription("Invalid access token"), new Metadata());
            return new ServerCall.Listener<>() { };
        }
    }

    private List<String> parseRoles(Object value) {
        if (value == null) {
            return List.of();
        }
        if (!(value instanceof List<?> values) || values.stream().anyMatch(role -> !(role instanceof String))) {
            throw new JwtException("Invalid roles claim");
        }
        return values.stream().map(String.class::cast).toList();
    }
}
