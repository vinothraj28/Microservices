package com.microservices.gateway.controllers;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeoutException;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.codec.DecodingException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/v1/ai")
public class GuideChatController {

    private final WebClient aiClient;

    public GuideChatController(@Value("${AI_SERVICE_BASE_URL:http://localhost:8083}") String aiBaseUrl) {
        this.aiClient = WebClient.builder().baseUrl(aiBaseUrl).build();
    }

    @PostMapping("/questions")
    public Mono<Answer> answer(@RequestBody Question request) {
        if (request.question() == null || request.question().isBlank() || request.question().length() > 1000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Question must contain 1 to 1000 characters");
        }
        List<Turn> history = request.history() == null ? List.of() : request.history();
        if (history.size() > 3 || history.stream().anyMatch(turn -> turn == null
                || turn.question() == null || turn.question().isBlank() || turn.question().length() > 1000
                || turn.answer() == null || turn.answer().isBlank() || turn.answer().length() > 2000)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Conversation history is invalid");
        }

        return aiClient.post()
                .uri("/api/v1/ai/questions")
                .bodyValue(new Question(request.question().trim(), history))
                .retrieve()
                .bodyToMono(Answer.class)
                .switchIfEmpty(Mono.error(new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "AI service returned an empty response")))
                .flatMap(answer -> {
                    if (answer.answer() == null || answer.answer().isBlank()) {
                        return Mono.error(new ResponseStatusException(
                                HttpStatus.BAD_GATEWAY, "AI service returned an empty answer"));
                    }
                    return Mono.just(answer);
                })
                .timeout(Duration.ofMinutes(5))
                .onErrorMap(WebClientResponseException.class, error -> {
                    HttpStatus status = switch (error.getStatusCode().value()) {
                        case 400 -> HttpStatus.BAD_REQUEST;
                        case 503 -> HttpStatus.SERVICE_UNAVAILABLE;
                        default -> HttpStatus.BAD_GATEWAY;
                    };
                    return new ResponseStatusException(status, "AI service could not answer the request", error);
                })
                .onErrorMap(WebClientRequestException.class, error ->
                        new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI service is unavailable", error))
                .onErrorMap(DecodingException.class, error ->
                        new ResponseStatusException(HttpStatus.BAD_GATEWAY, "AI service returned an invalid response", error))
                .onErrorMap(TimeoutException.class, error ->
                        new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT, "AI service request timed out", error));
    }

    public record Question(String question, List<Turn> history) {
    }

    public record Turn(String question, String answer) {
    }

    public record Answer(String answer) {
    }
}
