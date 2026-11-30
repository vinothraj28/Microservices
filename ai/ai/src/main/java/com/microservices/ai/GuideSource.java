package com.microservices.ai;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;

import org.springframework.ai.document.Document;
import org.springframework.ai.reader.TextReader;
import org.springframework.core.io.ClassPathResource;

final class GuideSource {

	static final String SOURCE = "bookquick-user-guide";
	private static final String SPLITTER_VERSION = "token-400-overlap-40-v1";
	private static final long MAX_DOCUMENT_BYTES = 64 * 1024;

	private GuideSource() {
	}

	static Guide load() throws IOException, NoSuchAlgorithmException {
		ClassPathResource resource = new ClassPathResource("knowledge-base/bookquick-user-guide.txt");
		if (resource.contentLength() > MAX_DOCUMENT_BYTES) {
			throw new IllegalStateException("User guide exceeds the ingestion size limit");
		}

		TextReader reader = new TextReader(resource);
		reader.setCharset(StandardCharsets.UTF_8);
		List<Document> documents = reader.get();
		if (documents.size() != 1 || documents.get(0).getText() == null
				|| documents.get(0).getText().isBlank()) {
			throw new IllegalStateException("User guide is missing or empty");
		}

		String text = documents.get(0).getText();
		String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
				.digest(text.getBytes(StandardCharsets.UTF_8)));
		return new Guide(documents.get(0), SPLITTER_VERSION + "-" + digest);
	}

	record Guide(Document document, String version) {
	}
}
