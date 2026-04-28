export type Role = "lawyer" | "founder";

const MAX_CHARS = 50000;
const CHUNK_SIZE = 900;
const MAX_CHUNKS = 150;

const ROLE_PDFS: Record<Role, string[]> = {
  lawyer: [
    "/docs/lawyer/constitution.pdf",
    "/docs/lawyer/ipc.pdf",
    "/docs/lawyer/companies_act.pdf",
  ],
  founder: ["/docs/founder/gst.pdf", "/docs/founder/startup_guide.pdf"],
};

export function cleanPdfText(text: string) {
  return text.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
}

export function splitIntoChunks(text: string, chunkSize = CHUNK_SIZE) {
  const chunks: string[] = [];
  const OVERLAP = Math.floor(chunkSize * 0.2); // 20% overlap between chunks

  const paragraphs = text.split(/\n+/);

  let buffer = "";

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) continue;

    if ((buffer + clean).length > chunkSize) {
      if (buffer.length > 100) {
        chunks.push(buffer.trim());
        // Keep last 20% of buffer for overlap with next chunk
        buffer = buffer.slice(-OVERLAP) + " " + clean;
      } else {
        buffer = clean;
      }
    } else {
      buffer += " " + clean;
    }
  }

  if (buffer.length > 100) {
    chunks.push(buffer.trim());
  }

  // Remove exact duplicate chunks
  return [...new Set(chunks)];
}

async function extractTextFromPdf(url: string) {
  // pdf.js is loaded lazily in the browser so Next does not evaluate it during prerender.
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const loadingTask = pdfjsLib.getDocument(url);
  const pdf = await loadingTask.promise;
  const pages: string[] = [];

  // pdf.js runs fully in the browser here, so there is no server parsing step.
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const textItems = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(cleanPdfText(textItems));
  }

  const extractedText = pages.join("\n");
  console.log("[pdf] extracted text length", { url, length: extractedText.length });
  return extractedText;
}

export function getChunkCacheKey(role: Role) {
  return `ai-legal-assistant-gemini-chunks-${role}-v3-fixed`;
}

export async function extractPdfChunksForRole(role: Role) {
  const pdfUrls = ROLE_PDFS[role];
  const cacheKey = getChunkCacheKey(role);
  const cachedValue = window.localStorage.getItem(cacheKey);

  if (cachedValue) {
    try {
      const parsedCache = JSON.parse(cachedValue) as string[];
      if (Array.isArray(parsedCache) && parsedCache.length > 0) {
        console.log("[pdf] loaded cached chunks", { role, count: parsedCache.length });
        return parsedCache;
      }
    } catch (error) {
      console.warn("[pdf] invalid chunk cache, rebuilding", { role, error });
    }
  }

  const allTexts: string[] = [];

  for (const pdfUrl of pdfUrls) {
    const text = await extractTextFromPdf(pdfUrl);
    if (!text) {
      throw new Error(`PDF not loaded: ${pdfUrl}`);
    }
    allTexts.push(text);
  }

  const combinedText = allTexts.join("\n").slice(0, MAX_CHARS);
  const chunks = splitIntoChunks(combinedText, CHUNK_SIZE)
    .filter((chunk) => chunk.trim().length > 0)
    .slice(0, MAX_CHUNKS);

  window.localStorage.setItem(cacheKey, JSON.stringify(chunks));
  console.log("[pdf] cached chunks", { role, count: chunks.length });

  return chunks;
}
