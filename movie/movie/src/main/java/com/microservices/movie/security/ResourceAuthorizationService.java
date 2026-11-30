package com.microservices.movie.security;

import com.microservices.movie.exceptions.AuthorizationException;
import com.microservices.movie.exceptions.ResourceNotFoundException;
import com.microservices.movie.models.entities.Booking;
import com.microservices.movie.models.entities.Payment;
import com.microservices.movie.models.entities.SeatLock;
import com.microservices.movie.models.entities.Show;
import com.microservices.movie.models.entities.Theater;
import com.microservices.movie.models.entities.Ticket;
import com.microservices.movie.repositories.BookingRepository;
import com.microservices.movie.repositories.PaymentRepository;
import com.microservices.movie.repositories.SeatLockRepository;
import com.microservices.movie.repositories.ShowRepository;
import com.microservices.movie.repositories.TheaterRepository;
import com.microservices.movie.repositories.TicketRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class ResourceAuthorizationService {

    private final TheaterRepository theaterRepository;
    private final ShowRepository showRepository;
    private final BookingRepository bookingRepository;
    private final PaymentRepository paymentRepository;
    private final TicketRepository ticketRepository;
    private final SeatLockRepository seatLockRepository;

    public AuthenticatedUser actor() {
        return AuthenticatedUser.require();
    }

    public Theater requireTheaterOwner(UUID theaterId) {
        Theater theater = theaterRepository.findById(theaterId)
                .orElseThrow(() -> new ResourceNotFoundException("Theater", theaterId.toString()));
        requireSameUser(theater.getOwnerId(), "theater");
        return theater;
    }

    public Show requireShowOwner(UUID showId) {
        Show show = showRepository.findDetailedById(showId)
                .orElseThrow(() -> new ResourceNotFoundException("Show", showId.toString()));
        if (show.getScreen() == null || show.getScreen().getTheater() == null) {
            throw new AuthorizationException("Show is not assigned to an owned theater");
        }
        requireSameUser(show.getScreen().getTheater().getOwnerId(), "show");
        return show;
    }

    public Booking requireBookingOwner(UUID bookingId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking", bookingId.toString()));
        requireSameUser(booking.getUserId(), "booking");
        return booking;
    }

    public Payment requirePaymentOwner(UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId.toString()));
        requireSameUser(payment.getBooking().getUserId(), "payment");
        return payment;
    }

    public Ticket requireTicketOwner(UUID ticketId) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", ticketId.toString()));
        requireSameUser(ticket.getBooking().getUserId(), "ticket");
        return ticket;
    }

    public SeatLock requireSeatLockOwner(UUID lockId) {
        SeatLock lock = seatLockRepository.findById(lockId)
                .orElseThrow(() -> new ResourceNotFoundException("SeatLock", lockId.toString()));
        requireSameUser(lock.getUserId(), "seat lock");
        return lock;
    }

    private void requireSameUser(UUID ownerId, String resource) {
        UUID actorId = actor().userId();
        if (ownerId == null || !ownerId.equals(actorId)) {
            log.warn("Authorization denied: actor={} resource={}", actorId, resource);
            throw new AuthorizationException("You are not authorized to access this " + resource);
        }
    }
}
