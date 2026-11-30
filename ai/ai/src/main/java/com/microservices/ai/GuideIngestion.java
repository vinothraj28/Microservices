package com.microservices.ai;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("guide-ingest")
public class GuideIngestion implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(GuideIngestion.class);
	private final VectorStore vectorStore;

	public GuideIngestion(VectorStore vectorStore) {
		this.vectorStore = vectorStore;
	}

	@Override
	public void run(ApplicationArguments args) throws IOException, NoSuchAlgorithmException {
		GuideSource.Guide guide = GuideSource.load();

		TokenTextSplitter splitter = TokenTextSplitter.builder()
				.withChunkSize(400)
				.withChunkOverlap(40)
				.withMinChunkLengthToEmbed(0)
				.withMaxNumChunks(100000)
				.build();

		List<Document> splitDocuments = splitter.split(guide.document());
		if (splitDocuments.isEmpty()) {
			throw new IllegalStateException("User guide produced no chunks");
		}

		List<Document> chunks = new ArrayList<>();
		for (int i = 0; i < splitDocuments.size(); i++) {
			String chunkId = UUID.nameUUIDFromBytes((GuideSource.SOURCE + ":" + guide.version() + ":" + i)
					.getBytes(StandardCharsets.UTF_8)).toString();
			chunks.add(new Document(chunkId, splitDocuments.get(i).getText(),
					Map.of("source", GuideSource.SOURCE, "source_file", "bookquick-user-guide.txt",
							"guide_version", guide.version(), "chunk_index", i)));
		}

		vectorStore.add(chunks);
		log.info("Ingested {} chunks for source {} and guide version {}",
				chunks.size(), GuideSource.SOURCE, guide.version());
	}
}
