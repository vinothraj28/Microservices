package com.microservices.movie.mappers;

import com.google.protobuf.Timestamp;
import com.microservices.movie.grpc.MovieResponse;
import com.microservices.movie.models.entities.Movie;
import org.mapstruct.Mapper;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Mapper(componentModel = "spring")
public interface MovieMapper {

    default MovieResponse toMovieResponse(Movie movie) {
        if (movie == null) {
            return MovieResponse.getDefaultInstance();
        }

        return MovieResponse.newBuilder()
                .setMovieId(toStringOrEmpty(movie.getId()))
                .setTitle(toStringOrEmpty(movie.getTitle()))
                .setDescription(toStringOrEmpty(movie.getDescription()))
                .setDurationMinutes(movie.getDurationMinutes() != null ? movie.getDurationMinutes() : 0)
                .setGenre(toStringOrEmpty(movie.getGenre()))
                .setLanguage(toStringOrEmpty(movie.getLanguage()))
                .setReleaseDate(movie.getReleaseDate() != null ? movie.getReleaseDate().toString() : "")
                .setPosterUrl(toStringOrEmpty(movie.getPosterUrl()))
                .setTrailerUrl(toStringOrEmpty(movie.getTrailerUrl()))
                .setRating(toStringOrEmpty(movie.getRating()))
                .addAllCast(nullSafeList(movie.getCast()))
                .addAllCrew(nullSafeList(movie.getCrew()))
                .setCreatedAt(toTimestamp(movie.getCreatedAt()))
                .setUpdatedAt(toTimestamp(movie.getUpdatedAt()))
                .setImageId(movie.getImage() != null ? String.valueOf(movie.getImage().getId()) : "")
                .build();
    }

    private static String toStringOrEmpty(UUID value) {
        return value != null ? value.toString() : "";
    }

    private static String toStringOrEmpty(String value) {
        return value != null ? value : "";
    }

    private static List<String> nullSafeList(List<String> values) {
        return values != null ? values : Collections.emptyList();
    }

    private static Timestamp toTimestamp(Instant instant) {
        if (instant == null) {
            return Timestamp.getDefaultInstance();
        }
        return Timestamp.newBuilder()
                .setSeconds(instant.getEpochSecond())
                .setNanos(instant.getNano())
                .build();
    }
}