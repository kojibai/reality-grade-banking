import { jcsCanonicalize } from "@/app/utils/jcs";
import { sha256Hex } from "@/app/utils/sha256";

export const TWIN_CHARACTER_DIMENSIONS = [
  "reflection",
  "expression",
  "pace",
  "energy",
  "narrative",
  "playfulness",
  "declaration",
  "exploration",
] as const;

export type TwinCharacterDimension =
  (typeof TWIN_CHARACTER_DIMENSIONS)[number];
export type TwinCharacterVector = Record<TwinCharacterDimension, number>;
export type TwinCharacterContentBasis =
  | "caption"
  | "claim"
  | "long-form"
  | "document"
  | "lyrics"
  | "sealed-transcript"
  | "audio-cadence"
  | "media-structure";

export type TwinShowcaseCharacterSource = {
  receizId: string;
  artifactProofHash: string;
  mediaHash: string | null;
  kaiPulse: string;
  mediaKind: string;
  content: Array<{ basis: TwinCharacterContentBasis; text: string }>;
};

export type TwinShowcaseCharacterContribution = {
  schema: "receiz.world.twin-character-contribution.v1";
  projectionModel: typeof TWIN_CHARACTER_PROJECTION_MODEL;
  source: TwinShowcaseCharacterSource;
  dimensions: TwinCharacterVector;
  depthWeight: number;
  contributionHash: string;
};

export type TwinCharacterGenome = {
  schema: "receiz.world.twin-character-genome.v1";
  projectionModel: typeof TWIN_CHARACTER_PROJECTION_MODEL;
  owner: { userId: string; username: string };
  sourceTwinBundlePayloadHash: string;
  knownKaiHead: string;
  baseline: TwinCharacterVector;
  expressiveMin: TwinCharacterVector;
  expressiveMax: TwinCharacterVector;
  motionSeed: string;
  evidence: {
    artifactCount: number;
    contributionHashes: string[];
  };
  genomeHash: string;
};

export const TWIN_CHARACTER_PROJECTION_MODEL =
  "receiz.showcase-character.phi.v1" as const;

const PHI = (1 + Math.sqrt(5)) / 2;
const CONTRIBUTION_DEPTH_MAX = 0.34;
const BASELINE_LIMIT = 0.58;
const EXPRESSIVE_LIMIT = 0.72;

const REFLECTIVE_WORDS = [
  "consider",
  "evidence",
  "examine",
  "learn",
  "meaning",
  "notice",
  "pause",
  "reflect",
  "remember",
  "understand",
  "why",
] as const;
const DIRECT_WORDS = [
  "always",
  "clear",
  "do",
  "exact",
  "is",
  "must",
  "never",
  "now",
  "proof",
  "will",
] as const;
const PLAYFUL_WORDS = [
  "fun",
  "game",
  "haha",
  "joy",
  "laugh",
  "play",
  "surprise",
  "wild",
  "wow",
] as const;
const EXPLORATORY_WORDS = [
  "could",
  "discover",
  "explore",
  "how",
  "imagine",
  "maybe",
  "possibility",
  "question",
  "what",
  "wonder",
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Number(value.toFixed(6));
}

function bounded(value: number): number {
  return round(clamp(value, -1, 1));
}

export function neutralTwinCharacterVector(): TwinCharacterVector {
  return {
    reflection: 0,
    expression: 0,
    pace: 0,
    energy: 0,
    narrative: 0,
    playfulness: 0,
    declaration: 0,
    exploration: 0,
  };
}

function normalizeContent(
  content: TwinShowcaseCharacterSource["content"],
): TwinShowcaseCharacterSource["content"] {
  const seen = new Set<string>();
  const normalized: TwinShowcaseCharacterSource["content"] = [];

  for (const row of content) {
    const text = row.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const key = `${row.basis}\u0000${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({ basis: row.basis, text });
  }

  return normalized;
}

function wordHits(words: string[], lexicon: readonly string[]): number {
  const vocabulary = new Set(words);
  return lexicon.reduce((total, word) => total + Number(vocabulary.has(word)), 0);
}

function projectDimensions(content: TwinShowcaseCharacterSource["content"]): {
  dimensions: TwinCharacterVector;
  depthWeight: number;
} {
  const text = content.map((row) => row.text).join("\n");
  const words = text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const sentences = text.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
  const paragraphs = content.length;
  const wordCount = Math.max(1, words.length);
  const sentenceCount = Math.max(1, sentences.length);
  const averageSentenceLength = wordCount / sentenceCount;
  const questionRatio = (text.match(/\?/g)?.length ?? 0) / sentenceCount;
  const exclamationRatio = (text.match(/!/g)?.length ?? 0) / sentenceCount;
  const commaRatio = (text.match(/[,;:—-]/g)?.length ?? 0) / sentenceCount;
  const firstPersonRatio = words.filter((word) =>
    ["i", "i'm", "i've", "me", "my", "mine", "we", "our"].includes(word),
  ).length / wordCount;
  const reflective = wordHits(words, REFLECTIVE_WORDS) / Math.sqrt(wordCount);
  const direct = wordHits(words, DIRECT_WORDS) / Math.sqrt(wordCount);
  const playful = wordHits(words, PLAYFUL_WORDS) / Math.sqrt(wordCount);
  const exploratory = wordHits(words, EXPLORATORY_WORDS) / Math.sqrt(wordCount);
  const lengthDepth = clamp(Math.log2(wordCount + 1) / 8, 0, 1);
  const paragraphRhythm = clamp((paragraphs - 1) / 5, 0, 1);

  return {
    dimensions: {
      reflection: bounded(reflective * 1.4 + commaRatio * 0.18 - direct * 0.2),
      expression: bounded(exclamationRatio * 0.7 + firstPersonRatio * 1.4 + playful * 0.3),
      pace: bounded(0.45 - averageSentenceLength / 26 - commaRatio * 0.16),
      energy: bounded(exclamationRatio * 0.8 + direct * 0.34 + playful * 0.24 - reflective * 0.18),
      narrative: bounded(lengthDepth * 0.7 + paragraphRhythm * 0.35 + firstPersonRatio * 0.55),
      playfulness: bounded(playful * 1.45 + exclamationRatio * 0.24),
      declaration: bounded(direct * 1.1 - questionRatio * 0.55),
      exploration: bounded(exploratory * 1.25 + questionRatio * 0.7 + reflective * 0.18),
    },
    depthWeight: round(
      Math.min(CONTRIBUTION_DEPTH_MAX, 0.08 + lengthDepth * 0.2 + paragraphRhythm * 0.06),
    ),
  };
}

export async function buildTwinShowcaseCharacterContribution(
  input: TwinShowcaseCharacterSource,
): Promise<TwinShowcaseCharacterContribution> {
  const source: TwinShowcaseCharacterSource = {
    receizId: input.receizId.trim(),
    artifactProofHash: input.artifactProofHash.trim().toLowerCase(),
    mediaHash: input.mediaHash?.trim().toLowerCase() || null,
    kaiPulse: input.kaiPulse.trim(),
    mediaKind: input.mediaKind.trim().toLowerCase(),
    content: normalizeContent(input.content),
  };
  const projection = projectDimensions(source.content);
  const core = {
    schema: "receiz.world.twin-character-contribution.v1" as const,
    projectionModel: TWIN_CHARACTER_PROJECTION_MODEL,
    source,
    dimensions: projection.dimensions,
    depthWeight: projection.depthWeight,
  };

  return {
    ...core,
    contributionHash: await sha256Hex(jcsCanonicalize(core)),
  };
}

function compareContributions(
  left: TwinShowcaseCharacterContribution,
  right: TwinShowcaseCharacterContribution,
): number {
  try {
    const kaiOrder = BigInt(left.source.kaiPulse) - BigInt(right.source.kaiPulse);
    if (kaiOrder < 0n) return -1;
    if (kaiOrder > 0n) return 1;
  } catch {
    const lexical = left.source.kaiPulse.localeCompare(right.source.kaiPulse);
    if (lexical !== 0) return lexical;
  }
  return left.contributionHash.localeCompare(right.contributionHash);
}

export async function buildTwinCharacterGenome(args: {
  owner: { userId: string; username: string };
  sourceTwinBundlePayloadHash: string;
  contributions: TwinShowcaseCharacterContribution[];
}): Promise<TwinCharacterGenome> {
  const contributions = [...args.contributions].sort(compareContributions);
  const baseline = neutralTwinCharacterVector();
  let totalWeight = 0;

  contributions.forEach((contribution, index) => {
    const recency = contributions.length - 1 - index;
    const phiWeight = contribution.depthWeight / Math.pow(PHI, recency / 3);
    totalWeight += phiWeight;
    for (const dimension of TWIN_CHARACTER_DIMENSIONS) {
      baseline[dimension] += contribution.dimensions[dimension] * phiWeight;
    }
  });

  if (totalWeight > 0) {
    for (const dimension of TWIN_CHARACTER_DIMENSIONS) {
      baseline[dimension] = round(
        clamp(baseline[dimension] / totalWeight, -BASELINE_LIMIT, BASELINE_LIMIT),
      );
    }
  }

  const expressiveMin = neutralTwinCharacterVector();
  const expressiveMax = neutralTwinCharacterVector();
  for (const dimension of TWIN_CHARACTER_DIMENSIONS) {
    const center = baseline[dimension];
    const span = 0.08 + Math.min(0.14, Math.abs(center) * 0.18);
    expressiveMin[dimension] = round(clamp(center - span, -EXPRESSIVE_LIMIT, EXPRESSIVE_LIMIT));
    expressiveMax[dimension] = round(clamp(center + span, -EXPRESSIVE_LIMIT, EXPRESSIVE_LIMIT));
  }

  const contributionHashes = contributions.map((item) => item.contributionHash);
  const motionSeed = await sha256Hex(
    jcsCanonicalize({
      projectionModel: TWIN_CHARACTER_PROJECTION_MODEL,
      owner: args.owner,
      sourceTwinBundlePayloadHash: args.sourceTwinBundlePayloadHash,
      contributionHashes,
    }),
  );
  const core = {
    schema: "receiz.world.twin-character-genome.v1" as const,
    projectionModel: TWIN_CHARACTER_PROJECTION_MODEL,
    owner: {
      userId: args.owner.userId.trim(),
      username: args.owner.username.trim(),
    },
    sourceTwinBundlePayloadHash: args.sourceTwinBundlePayloadHash.trim().toLowerCase(),
    knownKaiHead: contributions.at(-1)?.source.kaiPulse ?? "0",
    baseline,
    expressiveMin,
    expressiveMax,
    motionSeed,
    evidence: {
      artifactCount: contributions.length,
      contributionHashes,
    },
  };

  return {
    ...core,
    genomeHash: await sha256Hex(jcsCanonicalize(core)),
  };
}
