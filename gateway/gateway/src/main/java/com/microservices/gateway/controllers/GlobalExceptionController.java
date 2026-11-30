package com.microservices.gateway.controllers;


import com.microservices.gateway.DTOS.errors.ErrorResponseDTO;
import com.microservices.gateway.excpetions.AuthenticationException;
import com.microservices.gateway.excpetions.ImageException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionController {

    /**
     * Handle authentication failures (invalid credentials, MFA code, etc.)
     */
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponseDTO> handleAuthenticationException(
            AuthenticationException ex,
            ServerHttpRequest request) {
        log.warn("Authentication failed: {}", ex.getMessage());
        return buildErrorResponse(
                HttpStatus.UNAUTHORIZED,
                ex.getMessage(),
                request.getURI().getPath()
        );
    }

    @ExceptionHandler(ImageException.class)
    public ResponseEntity<ErrorResponseDTO> handleImageException(
            ImageException ex,
            ServerHttpRequest request) {
        log.error("Image processing failed: {}", ex.getMessage());
        return buildErrorResponse(
                HttpStatus.INTERNAL_SERVER_ERROR,
                ex.getMessage(),
                request.getURI().getPath()
        );
    }

    @ExceptionHandler(StatusRuntimeException.class)
    public ResponseEntity<ErrorResponseDTO> handleGrpcException(
            StatusRuntimeException ex,
            ServerHttpRequest request) {

        Status.Code code = ex.getStatus().getCode();

        if (code == Status.Code.INVALID_ARGUMENT) {
            return buildErrorResponse(
                    HttpStatus.BAD_REQUEST,
                    grpcMessage(ex, "Invalid request"),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.FAILED_PRECONDITION) {
            return buildErrorResponse(
                    HttpStatus.CONFLICT,
                    grpcMessage(ex, "Request precondition failed"),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.ALREADY_EXISTS) {
            return buildErrorResponse(
                    HttpStatus.CONFLICT,
                    ex.getStatus().getDescription(),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.NOT_FOUND) {
            return buildErrorResponse(
                    HttpStatus.NOT_FOUND,
                    ex.getStatus().getDescription(),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.UNAUTHENTICATED) {
            return buildErrorResponse(
                    HttpStatus.UNAUTHORIZED,
                    grpcMessage(ex, "Authentication required"),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.PERMISSION_DENIED) {
            return buildErrorResponse(
                    HttpStatus.FORBIDDEN,
                    grpcMessage(ex, "Access denied"),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.UNAVAILABLE) {
            return buildErrorResponse(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    grpcMessage(ex, "Profile service is unavailable"),
                    request.getURI().getPath()
            );
        }

        if (code == Status.Code.DEADLINE_EXCEEDED) {
            return buildErrorResponse(
                    HttpStatus.GATEWAY_TIMEOUT,
                    grpcMessage(ex, "Profile service timed out"),
                    request.getURI().getPath()
            );
        }

        return buildErrorResponse(
                HttpStatus.INTERNAL_SERVER_ERROR,
                grpcMessage(ex, "Internal gRPC error"),
                request.getURI().getPath()
        );
    }

    private String grpcMessage(StatusRuntimeException ex, String fallbackMessage) {
        String description = ex.getStatus().getDescription();
        if (description == null || description.isBlank()) {
            return fallbackMessage + " (grpc code: " + ex.getStatus().getCode() + ")";
        }
        return description + " (grpc code: " + ex.getStatus().getCode() + ")";
    }

    public ResponseEntity<ErrorResponseDTO> buildErrorResponse(HttpStatus status, String message, String path){
        ErrorResponseDTO error = new ErrorResponseDTO(
                status.value(),
                message,
                path,
                Instant.now(),
                UUID.randomUUID().toString()
        );
        return ResponseEntity.status(status).body(error);

    }
}
