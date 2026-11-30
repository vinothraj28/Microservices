package com.microservices.movie.security;

import com.microservices.movie.exceptions.AuthorizationException;
import io.grpc.Context;

import java.util.List;
import java.util.UUID;

public record AuthenticatedUser(UUID userId, List<String> roles) {

    public static final Context.Key<AuthenticatedUser> CONTEXT_KEY =
            Context.key("authenticated-user");

    public static AuthenticatedUser require() {
        AuthenticatedUser user = CONTEXT_KEY.get();
        if (user == null) {
            throw new AuthorizationException("Authenticated user required");
        }
        return user;
    }
}
