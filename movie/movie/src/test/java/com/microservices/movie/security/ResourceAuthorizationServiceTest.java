package com.microservices.movie.security;

import com.microservices.movie.exceptions.AuthorizationException;
import com.microservices.movie.models.entities.Booking;
import com.microservices.movie.models.entities.Screen;
import com.microservices.movie.models.entities.Show;
import com.microservices.movie.models.entities.Theater;
import com.microservices.movie.repositories.BookingRepository;
import com.microservices.movie.repositories.PaymentRepository;
import com.microservices.movie.repositories.SeatLockRepository;
import com.microservices.movie.repositories.ShowRepository;
import com.microservices.movie.repositories.TheaterRepository;
import com.microservices.movie.repositories.TicketRepository;
import io.grpc.Context;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ResourceAuthorizationServiceTest {

    @Mock
    private TheaterRepository theaterRepository;
    @Mock
    private ShowRepository showRepository;
    @Mock
    private BookingRepository bookingRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private TicketRepository ticketRepository;
    @Mock
    private SeatLockRepository seatLockRepository;

    private ResourceAuthorizationService authorization;

    @BeforeEach
    void setUp() {
        authorization = new ResourceAuthorizationService(
                theaterRepository,
                showRepository,
                bookingRepository,
                paymentRepository,
                ticketRepository,
                seatLockRepository
        );
    }

    @Test
    void allowsTheaterOwnerToManageTheater() {
        UUID actorId = UUID.randomUUID();
        UUID theaterId = UUID.randomUUID();
        Theater theater = Theater.builder().id(theaterId).ownerId(actorId).build();
        when(theaterRepository.findById(theaterId)).thenReturn(Optional.of(theater));

        as(actorId, () -> assertSame(theater, authorization.requireTheaterOwner(theaterId)));
    }

    @Test
    void deniesTheaterOwnedByAnotherUser() {
        UUID theaterId = UUID.randomUUID();
        Theater theater = Theater.builder().id(theaterId).ownerId(UUID.randomUUID()).build();
        when(theaterRepository.findById(theaterId)).thenReturn(Optional.of(theater));

        as(UUID.randomUUID(), () ->
                assertThrows(AuthorizationException.class,
                        () -> authorization.requireTheaterOwner(theaterId)));
    }

    @Test
    void deniesShowWhoseScreenBelongsToAnotherTheaterOwner() {
        UUID showId = UUID.randomUUID();
        Theater theater = Theater.builder().ownerId(UUID.randomUUID()).build();
        Screen screen = Screen.builder().theater(theater).build();
        Show show = Show.builder().id(showId).screen(screen).build();
        when(showRepository.findDetailedById(showId)).thenReturn(Optional.of(show));

        as(UUID.randomUUID(), () ->
                assertThrows(AuthorizationException.class,
                        () -> authorization.requireShowOwner(showId)));
    }

    @Test
    void deniesBookingOwnedByAnotherUser() {
        UUID bookingId = UUID.randomUUID();
        Booking booking = Booking.builder().id(bookingId).userId(UUID.randomUUID()).build();
        when(bookingRepository.findById(bookingId)).thenReturn(Optional.of(booking));

        as(UUID.randomUUID(), () ->
                assertThrows(AuthorizationException.class,
                        () -> authorization.requireBookingOwner(bookingId)));
    }

    @Test
    void deniesOwnerlessLegacyTheater() {
        UUID theaterId = UUID.randomUUID();
        Theater theater = Theater.builder().id(theaterId).build();
        when(theaterRepository.findById(theaterId)).thenReturn(Optional.of(theater));

        as(UUID.randomUUID(), () ->
                assertThrows(AuthorizationException.class,
                        () -> authorization.requireTheaterOwner(theaterId)));
    }

    private void as(UUID userId, Runnable action) {
        Context context = Context.current().withValue(
                AuthenticatedUser.CONTEXT_KEY,
                new AuthenticatedUser(userId, List.of())
        );
        context.run(action);
    }
}
