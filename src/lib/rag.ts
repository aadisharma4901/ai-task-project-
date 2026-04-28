import type { Role } from "@/lib/pdf";

export type RetrievedChunk = {
  text: string;
  score: number;
  preview: string;
};

export type FormattedAnswer = {
  mainAnswer: string;
  keyPoints: string[];
  sources: string[];
};


const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "do",
  "for",
  "how",
  "in",
  "is",
  "of",
  "the",
  "to",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
]);

const ROLE_KEYWORDS: Record<Role, string[]> = {
  lawyer: ["ipc", "section", "law", "crime"],
  founder: ["startup", "company", "gst", "business"],
};

const SECTION_REGEX = /section\s+\d+[a-z0-9-]*/gi;
const SENTENCE_SECTION_REGEX = /section\s+\d+/i;
const MIN_CHUNK_LENGTH = 120;
const MIN_CONFIDENCE_SCORE = 5;

function normalizeSpacing(text: unknown) {
  if (typeof text !== "string") {
    return "";
  }
  return text.replace(/\s+/g, " ").trim();
}

export function tokenizeQuery(query: string) {
  return (
    query
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.filter((token) => !STOP_WORDS.has(token)) ?? []
  );
}

function extractNumericTokens(tokens: string[]) {
  return tokens.filter((token) => /\d+/.test(token));
}

export function isQuestionAllowedForRole(role: Role, question: string): boolean {
  const normalizedQuestion = normalizeQuery(question);
  
  // Allow all questions temporarily - can be re-enabled if needed
  // return true;
  
  const roleKeywords = ROLE_KEYWORDS[role];
  const hasRoleKeyword = roleKeywords.some((keyword) => 
    normalizedQuestion.includes(keyword)
  );
  
  if (role === "founder") {
    return (
      hasRoleKeyword ||
      normalizedQuestion.includes("register") ||
      normalizedQuestion.includes("incorporate") ||
      normalizedQuestion.includes("incorporation") ||
      normalizedQuestion.includes("company") ||
      normalizedQuestion.includes("gst") ||
      normalizedQuestion.includes("tax") ||
      normalizedQuestion.includes("business") ||
      normalizedQuestion.includes("startup") ||
      normalizedQuestion.includes("steps")
    );
  }
  
  // lawyer role
  return (
    hasRoleKeyword ||
    normalizedQuestion.includes("section") ||
    normalizedQuestion.includes("ipc") ||
    normalizedQuestion.includes("law") ||
    normalizedQuestion.includes("legal") ||
    normalizedQuestion.includes("constitution") ||
    normalizedQuestion.includes("crime") ||
    normalizedQuestion.includes("act")
  );
}

export function buildPrompt(
  role: Role,
  userQuestion: string,
  topChunks: string[],
) {
  const roleInstruction =
    role === "lawyer"
      ? "You are an Indian legal expert (lawyer). Answer only from the provided legal text."
      : "You are an India-focused startup advisor and business consultant (for founders). Answer only from the provided business and regulatory text.";

  const roleContext =
    role === "lawyer"
      ? "IMPORTANT: You are answering legal questions. Reference specific sections (IPC, Constitution, Companies Act) from the context. Focus on legal provisions, penalties, and procedures."
      : "IMPORTANT: You are answering business/startup questions. Reference specific regulations, procedures, and requirements for company registration, GST, and business compliance from the context.";

  return `${roleInstruction}

${roleContext}

You must answer ONLY using the provided context.
If the answer is not in the context, reply EXACTLY: Not in document.

Return the answer in this exact format:
Main Answer:
<summary>

Key Points:
* <point 1>
* <point 2>

Sources:
* <source 1>

Context:
${topChunks.join("\n\n")}

Question:
${userQuestion}`;
}
function normalizeQuery(query: string) {
  return query
    .toLowerCase()
    .replace(/register/g, "registration incorporation")
    .replace(/start/g, "start business company incorporation")
    .replace(/documents/g, "documents requirements certificates")
    .replace(/gst/g, "gst tax goods services tax")
    .replace(/fraud/g, "fraud cheating ipc 420")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreChunk(chunk: string, queryTokens: string[], numericTokens: string[]) {
  let score = 0;
  const text = chunk.toLowerCase();
  let keywordMatches = 0;

  // Create whole word boundary regex for exact matching
  const wholeWord = (term: string) => new RegExp(`\\b${term}\\b`, 'i');

  queryTokens.forEach((token) => {
    if (token.length < 2) return;

    if (/\d+/.test(token)) {
      // ✅ WHOLE WORD MATCH ONLY for numbers - NO partial matches!
      if (wholeWord(token).test(text)) {
        score += 8;
      }
      // ✅ Exact Section X match gets highest priority
      if (wholeWord(`section ${token}`).test(text)) {
        score += 15;
      }
      return;
    }

    // Normal keyword whole word match
    if (wholeWord(token).test(text)) {
      score += 3;
      keywordMatches += 1;
    }
  });

  // Bonus for multiple matching keywords
  if (keywordMatches >= 2) {
    score += 5;
  }
  if (keywordMatches >= 3) {
    score += 8;
  }

  // Bonus for matching all requested numbers
  if (numericTokens.length > 0) {
    const matchedNumbers = numericTokens.filter((token) => wholeWord(token).test(text)).length;
    if (matchedNumbers === numericTokens.length) {
      score += 12;
    } else if (matchedNumbers > 0) {
      score += matchedNumbers * 3;
    }
  }

  return score;
}

export function retrieveRelevantChunks(chunks: string[], query: string) {
  const normalized = normalizeQuery(query);
const queryTokens = tokenizeQuery(normalized);
  const numericTokens = extractNumericTokens(queryTokens);
  console.log("[rag] queryWords", queryTokens);

  const candidateChunks =
    numericTokens.length > 0
      ? chunks.filter((chunk) =>
          numericTokens.every((token) => chunk.toLowerCase().includes(token)),
        )
      : chunks;

  const scoredChunks = candidateChunks
    .map((chunk, index) => ({
      index,
      text: chunk,
      score: scoreChunk(chunk, queryTokens, numericTokens),
      preview: formatSourcePreview(chunk),
    }))
    .filter((chunk) => chunk.text.length >= MIN_CHUNK_LENGTH)
    .filter((chunk) => chunk.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      return left.index - right.index;
    });

  console.log(
    "[rag] chunk scores",
    scoredChunks.map((chunk) => ({
      score: chunk.score,
      preview: chunk.preview,
    })),
  );

  const selectedChunks = scoredChunks.slice(0, 3);

  console.log(
    "[rag] selected chunks",
    selectedChunks.map((chunk) => chunk.preview),
  );

  return selectedChunks.map(({ text, score, preview }) => ({
    text,
    score,
    preview,
  }));
}

export function hasRelevantRetrievedChunks(retrievedChunks: RetrievedChunk[]) {
  return (
    retrievedChunks.length > 0 &&
    (retrievedChunks[0]?.score ?? 0) >= MIN_CONFIDENCE_SCORE
  );
}

export function highlightLawSections(text: string) {
  return text.replace(SECTION_REGEX, (match) => `**${match.toUpperCase()}**`);
}

function splitQuestion(question: string) {
  return question
    .split(/and|also|,/gi)
    .map((q) => q.trim())
    .filter(Boolean);
}

function splitIntoSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => normalizeSpacing(sentence))
    .filter(Boolean);
}

function dedupeSentences(sentences: string[]) {
  const seen = new Set<string>();
  return sentences.filter((sentence) => {
    const normalized = sentence.toLowerCase();
    if (seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
} 

export function summarize(chunks: string[], queryTokens: string[]) {
  const sentences: string[] = [];

  chunks.forEach((chunk) => {
    chunk.split(/(?<=[.!?])\s+/).forEach((s) => {
      const lower = s.toLowerCase();

      const matchScore = queryTokens.reduce((acc, token) => {
        return acc + (lower.includes(token) ? 1 : 0);
      }, 0);

      if (matchScore >= 1 && s.length > 40) {
        sentences.push(s.trim());
      }
    });
  });

  const unique = Array.from(new Set(sentences));
  if (unique.length === 0) {
    const fallback = chunks.slice(0, 2);

    return {
      mainAnswer: fallback.join(" ").slice(0, 400),
      keyPoints: fallback.map((c) => c.slice(0, 120)),
    };
  }

  const mainAnswer = unique.slice(0, 2).join(" ");

  const keyPoints = unique.slice(0, 4);

  return {
    mainAnswer,
    keyPoints,
  };
}

export function formatSourcePreview(chunk: string) {
  return highlightLawSections(normalizeSpacing(chunk).slice(0, 180));
}

export function parseFormattedAnswer(answer: string, fallbackSources: string[]): FormattedAnswer {
  const normalized = answer.trim();

  if (!normalized || normalized === "Not in document") {
    return {
      mainAnswer: "Not in document",
      keyPoints: ["The answer was not found in the loaded document set."],
      sources: fallbackSources,
    };
  }

  const mainAnswerMatch = normalized.match(
    /Main Answer:\s*([\s\S]*?)(?:\n\s*Key Points:|$)/i,
  );
  const keyPointsMatch = normalized.match(
    /Key Points:\s*([\s\S]*?)(?:\n\s*Sources:|$)/i,
  );
  const sourcesMatch = normalized.match(/Sources:\s*([\s\S]*)$/i);

  const mainAnswer = highlightLawSections(
    normalizeSpacing(mainAnswerMatch?.[1] ?? normalized),
  );

  const keyPoints = (keyPointsMatch?.[1] ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 2)
    .map((line) => highlightLawSections(line));

  const sources = (sourcesMatch?.[1] ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((line) => highlightLawSections(line));

  return {
    mainAnswer,
    keyPoints:
      keyPoints.length > 0
        ? keyPoints
        : splitIntoSentences(mainAnswer).slice(0, 2),
    sources: sources.length > 0 ? sources : fallbackSources,
  };
}

export function buildLocalFormattedAnswer(
  role: Role,
  question: string,
  retrieved: RetrievedChunk[]
): FormattedAnswer {
  const parts = splitQuestion(question);

  let allText: string[] = [];

  parts.forEach((part) => {
    const tokens = tokenizeQuery(part);

    const summary = summarize(
      retrieved.map((c) => c.text),
      tokens
    );

    allText.push(summary.mainAnswer);
  });

  const finalAnswer = allText.join(" ");
  const truncatedAnswer = finalAnswer.slice(0, 600);

  // Role-specific framing for the answer
  const roleFraming =
    role === "lawyer"
      ? "Based on the legal documents provided (IPC, Constitution, Companies Act), "
      : "Based on the business and regulatory documents provided (GST, Startup Guide), ";

  const mainAnswer =
    truncatedAnswer.length > 50
      ? truncatedAnswer
      : truncatedAnswer.length > 0
        ? roleFraming + truncatedAnswer
        : "Not in document";

  return {
    mainAnswer,
    keyPoints: allText.slice(0, 3),
    sources: retrieved.map((c) => c.preview).slice(0, 3),
  };
}
