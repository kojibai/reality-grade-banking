import type { Plan } from "@/app/lib/premium/plan";
import {
  TWIN_CHARACTER_DIMENSIONS,
  type TwinCharacterGenome,
  type TwinCharacterVector,
  type TwinShowcaseCharacterContribution,
} from "@/app/lib/world/twinCharacterProjection";
import {
  parseWorldTwinPortraitAtlasManifest,
  type WorldTwinPortraitAtlasManifest,
} from "@/app/lib/world/twinPortraitAtlas";
import type { WorldTwinPromotionSnapshotView, WorldTwinSourceIdentityView } from "@/app/lib/world/types";
import { jcsCanonicalize } from "@/app/utils/jcs";
import { insertPngTextChunks, readPngTextChunk } from "@/app/utils/pngChunks";
import { base64UrlDecode, sha256Hex } from "@/app/utils/sha256";

export const WORLD_TWIN_MIND_SCHEMA = "receiz.world.public-twin.mind";
export const WORLD_TWIN_MIND_BUNDLE_CHUNK_KEY = "receiz.world.twin.bundle";
export const WORLD_TWIN_MIND_SIGNATURE_CHUNK_KEY = "receiz.world.twin.signature";

const HEX64_RE = /^[0-9a-f]{64}$/i;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

export type WorldTwinMindVoiceSample = {
  mime: string;
  dataBase64: string;
  sha256: string;
  byteLength: number;
};

export type WorldTwinMindBundle = {
  schema: typeof WORLD_TWIN_MIND_SCHEMA;
  version: 1;
  bundleId: string;
  exportedAt: string;
  owner: {
    userId: string;
    username: string;
    displayName: string;
    plan: Plan;
    profileAvatarUrl: string | null;
    bannerUrl: string | null;
    bio: string | null;
    stats: {
      // Omitted when the owner projection carries no social data. Zero is a real count.
      followers?: number;
      following?: number;
      originals: number;
    };
    profilePath: string;
    worldPath: string;
  };
  agent: {
    displayName: string;
    systemPersona: string;
    memoryScope: string;
    capabilities: string[];
    policy: Record<string, unknown>;
  } | null;
  avatar: {
    current: {
      visualStyle: string;
      sourceMediaReceizId: string | null;
      appearancePrompt: string;
      sourceImageUrl?: string | null;
      sourceIdentity?: WorldTwinSourceIdentityView | null;
      avatarImageUrl: string;
      generationProvider: string;
      generationModel: string | null;
      generationPrompt: string;
      motionProfileId: string | null;
      voiceProfileId: string | null;
      updatedAt: string;
      twinApproval?: WorldTwinPromotionSnapshotView | null;
    } | null;
    history: Array<{
      revision: number;
      visualStyle: string;
      avatarImageUrl: string;
      updatedAt: string;
    }>;
    voiceSample: WorldTwinMindVoiceSample | null;
  };
  world: {
    presence: {
      districtSlug: string;
      activity: string;
      roomId: string | null;
      updatedAt: string;
    } | null;
    ventures: Array<{
      title: string;
      summary: string;
      visibility: "public" | "private";
      districtSlug: string;
      createdAt: string;
      updatedAt: string;
    }>;
    receipts: Array<{
      kind: string;
      actionLabel: string;
      truthLayer: string;
      createdAt: string;
    }>;
    districts: Array<{
      slug: string;
      title: string;
      publicAccess: "open" | "gated" | "private";
      economicMode: string;
    }>;
  };
  showcase: {
    items: Array<{
      id: string;
      title: string;
      summary: string;
      mediaKind: string;
      /** Optional original coordinate in the private display index. */
      kaiPulse?: string | null;
      href: string;
      createdAt: string;
    }>;
    corpus: string[];
  };
  proofBrain?: {
    schema: "receiz.subject.proof_brain.v1";
    subjectId: string;
    subjectDigest: string;
    subjectHead: string;
    showcaseHead: string;
    showcaseHeadKai: string;
    historyHead: string;
    objectMerkleRoot: string;
    indexRoot: string;
    objectCount: string;
    operationCount: string;
    segmentCount: string;
    registryDigest: string;
    reducerDigest: string;
    completeHistoryContentAddress: string;
    primaryObjectsRequiredForReasoning: true;
    indexIsProofAuthority: false;
  };
  character?: {
    contributions: TwinShowcaseCharacterContribution[];
    genome: TwinCharacterGenome;
  } | null;
  portraitAtlas?: WorldTwinPortraitAtlasManifest | null;
  memory: {
    entries: Array<{
      scope: string;
      channel: string;
      visitorKey: string;
      ventureId: string | null;
      districtSlug: string | null;
      role: "user" | "assistant";
      body: string;
      createdAt: string;
    }>;
    importedTurns: number;
    lastImportedAt: string | null;
  };
};

export type WorldTwinMindPortableSignature = {
  algorithm: "ed25519-jcs-v1";
  keyId: string;
  publicKeyRawB64Url: string;
  payloadHash: string;
  signedAt: string;
  signatureB64Url: string;
};

export type WorldTwinMindLegacyHmacSignature = {
  algorithm: "hmac-sha256";
  keyId: string;
  payloadHash: string;
  signedAt: string;
  signature: string;
};

export type WorldTwinMindArtifactSignature =
  | WorldTwinMindPortableSignature
  | WorldTwinMindLegacyHmacSignature;

export type WorldTwinMindArtifactError =
  | "world_twin_mind_artifact_missing_bundle"
  | "world_twin_mind_artifact_missing_signature"
  | "world_twin_mind_artifact_invalid_bundle"
  | "world_twin_mind_artifact_invalid_signature"
  | "world_twin_mind_artifact_payload_hash_mismatch"
  | "world_twin_mind_artifact_signature_mismatch"
  | "world_twin_mind_artifact_untrusted_signature";

export type WorldTwinMindArtifactReadResult =
  | {
      ok: true;
      bundle: WorldTwinMindBundle;
      signature: WorldTwinMindArtifactSignature;
      portable: boolean;
      trust: "portable-ed25519" | "pinned-portable-ed25519" | "legacy-server-hmac";
    }
  | {
      ok: false;
      error: WorldTwinMindArtifactError;
    };

export type WorldTwinMindArtifactPayloadReadResult =
  | {
      ok: true;
      bundle: WorldTwinMindBundle;
      signature: WorldTwinMindArtifactSignature;
      portable: boolean;
    }
  | {
      ok: false;
      error: WorldTwinMindArtifactError;
    };

export type WorldTwinMindPinnedSignature = {
  keyId?: string;
  publicKeyRawB64Url?: string;
};

export function canonicalWorldTwinMindBundleJson(bundle: WorldTwinMindBundle): string {
  return jcsCanonicalize(bundle);
}

export function canonicalWorldTwinMindSignatureJson(signature: WorldTwinMindArtifactSignature): string {
  return jcsCanonicalize(signature);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeBase64Url(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length % 4 === 1 || !BASE64URL_RE.test(normalized)) return null;
  return normalized;
}

function normalizeHex64(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return HEX64_RE.test(normalized) ? normalized : null;
}

function isTwinCharacterVector(
  value: unknown,
  limit: number,
): value is TwinCharacterVector {
  if (!isRecord(value)) return false;
  return TWIN_CHARACTER_DIMENSIONS.every((dimension) => {
    const coordinate = value[dimension];
    return (
      typeof coordinate === "number" &&
      Number.isFinite(coordinate) &&
      coordinate >= -limit &&
      coordinate <= limit
    );
  });
}

function isTwinCharacterContribution(
  value: unknown,
): value is TwinShowcaseCharacterContribution {
  if (!isRecord(value) || !isRecord(value.source)) return false;
  if (value.schema !== "receiz.world.twin-character-contribution.v1") return false;
  if (value.projectionModel !== "receiz.showcase-character.phi.v1") return false;
  if (!normalizeHex64(value.contributionHash)) return false;
  if (!isTwinCharacterVector(value.dimensions, 1)) return false;
  if (
    typeof value.depthWeight !== "number" ||
    !Number.isFinite(value.depthWeight) ||
    value.depthWeight < 0 ||
    value.depthWeight > 0.34
  ) {
    return false;
  }
  const source = value.source;
  if (typeof source.receizId !== "string" || !source.receizId.trim()) return false;
  if (!normalizeHex64(source.artifactProofHash)) return false;
  if (source.mediaHash !== null && !normalizeHex64(source.mediaHash)) return false;
  if (typeof source.kaiPulse !== "string" || !/^\d+$/.test(source.kaiPulse)) return false;
  if (typeof source.mediaKind !== "string" || !source.mediaKind.trim()) return false;
  if (!Array.isArray(source.content)) return false;
  return source.content.every(
    (row) =>
      isRecord(row) &&
      typeof row.basis === "string" &&
      typeof row.text === "string" &&
      Boolean(row.text.trim()),
  );
}

function isTwinCharacterGenome(value: unknown): value is TwinCharacterGenome {
  if (!isRecord(value) || !isRecord(value.owner) || !isRecord(value.evidence)) {
    return false;
  }
  if (value.schema !== "receiz.world.twin-character-genome.v1") return false;
  if (value.projectionModel !== "receiz.showcase-character.phi.v1") return false;
  if (!normalizeHex64(value.sourceTwinBundlePayloadHash)) return false;
  if (!normalizeHex64(value.motionSeed) || !normalizeHex64(value.genomeHash)) return false;
  if (typeof value.owner.userId !== "string" || !value.owner.userId.trim()) return false;
  if (typeof value.owner.username !== "string" || !value.owner.username.trim()) return false;
  if (typeof value.knownKaiHead !== "string" || !/^\d+$/.test(value.knownKaiHead)) {
    return false;
  }
  if (!isTwinCharacterVector(value.baseline, 0.58)) return false;
  if (!isTwinCharacterVector(value.expressiveMin, 0.72)) return false;
  if (!isTwinCharacterVector(value.expressiveMax, 0.72)) return false;
  if (
    typeof value.evidence.artifactCount !== "number" ||
    !Number.isInteger(value.evidence.artifactCount) ||
    value.evidence.artifactCount < 0 ||
    !Array.isArray(value.evidence.contributionHashes) ||
    !value.evidence.contributionHashes.every((hash) => Boolean(normalizeHex64(hash)))
  ) {
    return false;
  }
  return value.evidence.artifactCount === value.evidence.contributionHashes.length;
}

function isTwinCharacterBundle(
  value: unknown,
): value is NonNullable<WorldTwinMindBundle["character"]> {
  if (!isRecord(value) || !Array.isArray(value.contributions)) return false;
  if (!value.contributions.every(isTwinCharacterContribution)) return false;
  const genome = value.genome;
  if (!isTwinCharacterGenome(genome)) return false;
  const hashes = value.contributions.map((item) => item.contributionHash);
  return (
    genome.evidence.artifactCount === value.contributions.length &&
    hashes.every((hash) => genome.evidence.contributionHashes.includes(hash))
  );
}

function parsePortableSignature(value: Record<string, unknown>): WorldTwinMindPortableSignature | null {
  if (value.algorithm !== "ed25519-jcs-v1") return null;
  const keyId = typeof value.keyId === "string" ? value.keyId.trim() : "";
  const publicKeyRawB64Url = normalizeBase64Url(value.publicKeyRawB64Url);
  const payloadHash = normalizeHex64(value.payloadHash);
  const signedAt = typeof value.signedAt === "string" ? value.signedAt.trim() : "";
  const signatureB64Url = normalizeBase64Url(value.signatureB64Url);
  if (!keyId || !publicKeyRawB64Url || !payloadHash || !signedAt || !signatureB64Url) return null;
  return {
    algorithm: "ed25519-jcs-v1",
    keyId,
    publicKeyRawB64Url,
    payloadHash,
    signedAt,
    signatureB64Url,
  };
}

function parseLegacyHmacSignature(value: Record<string, unknown>): WorldTwinMindLegacyHmacSignature | null {
  if (value.algorithm !== "hmac-sha256") return null;
  const keyId = typeof value.keyId === "string" ? value.keyId.trim() : "";
  const payloadHash = normalizeHex64(value.payloadHash);
  const signedAt = typeof value.signedAt === "string" ? value.signedAt.trim() : "";
  const signature = normalizeHex64(value.signature);
  if (!keyId || !payloadHash || !signedAt || !signature) return null;
  return {
    algorithm: "hmac-sha256",
    keyId,
    payloadHash,
    signedAt,
    signature,
  };
}

export function parseWorldTwinMindArtifactSignature(value: unknown): WorldTwinMindArtifactSignature | null {
  if (!isRecord(value)) return null;
  return parsePortableSignature(value) ?? parseLegacyHmacSignature(value);
}

export function parseWorldTwinMindBundle(value: unknown): WorldTwinMindBundle | null {
  if (!isRecord(value)) return null;
  if (value.schema !== WORLD_TWIN_MIND_SCHEMA) return null;
  if (value.version !== 1) return null;
  if (typeof value.bundleId !== "string" || !value.bundleId.trim()) return null;
  if (typeof value.exportedAt !== "string" || !value.exportedAt.trim()) return null;
  if (value.character !== undefined && value.character !== null && !isTwinCharacterBundle(value.character)) {
    return null;
  }
  if (
    value.portraitAtlas !== undefined &&
    value.portraitAtlas !== null &&
    !parseWorldTwinPortraitAtlasManifest(value.portraitAtlas)
  ) {
    return null;
  }
  return value as WorldTwinMindBundle;
}

export function embedWorldTwinMindArtifactChunks(args: {
  pngBytes: Uint8Array;
  bundle: WorldTwinMindBundle;
  signature: WorldTwinMindArtifactSignature;
}): Uint8Array {
  return insertPngTextChunks(args.pngBytes, [
    { keyword: WORLD_TWIN_MIND_BUNDLE_CHUNK_KEY, text: canonicalWorldTwinMindBundleJson(args.bundle) },
    { keyword: WORLD_TWIN_MIND_SIGNATURE_CHUNK_KEY, text: canonicalWorldTwinMindSignatureJson(args.signature) },
  ]);
}

export function readWorldTwinMindArtifactPayload(pngBytes: Uint8Array): WorldTwinMindArtifactPayloadReadResult {
  let bundleRaw: string | null = null;
  let signatureRaw: string | null = null;
  try {
    bundleRaw = readPngTextChunk(pngBytes, WORLD_TWIN_MIND_BUNDLE_CHUNK_KEY);
    signatureRaw = readPngTextChunk(pngBytes, WORLD_TWIN_MIND_SIGNATURE_CHUNK_KEY);
  } catch {
    return { ok: false, error: "world_twin_mind_artifact_invalid_bundle" };
  }
  if (!bundleRaw) return { ok: false, error: "world_twin_mind_artifact_missing_bundle" };
  if (!signatureRaw) return { ok: false, error: "world_twin_mind_artifact_missing_signature" };

  let parsedBundle: unknown;
  let parsedSignature: unknown;
  try {
    parsedBundle = JSON.parse(bundleRaw) as unknown;
  } catch {
    return { ok: false, error: "world_twin_mind_artifact_invalid_bundle" };
  }
  try {
    parsedSignature = JSON.parse(signatureRaw) as unknown;
  } catch {
    return { ok: false, error: "world_twin_mind_artifact_invalid_signature" };
  }

  const bundle = parseWorldTwinMindBundle(parsedBundle);
  if (!bundle) return { ok: false, error: "world_twin_mind_artifact_invalid_bundle" };
  const signature = parseWorldTwinMindArtifactSignature(parsedSignature);
  if (!signature) return { ok: false, error: "world_twin_mind_artifact_invalid_signature" };

  return {
    ok: true,
    bundle,
    signature,
    portable: signature.algorithm === "ed25519-jcs-v1",
  };
}

function toStrictArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(bytes.byteLength);
  out.set(bytes);
  return out.buffer;
}

function pinnedSignatureMatches(
  signature: WorldTwinMindPortableSignature,
  pinned: WorldTwinMindPinnedSignature | undefined,
): boolean {
  if (!pinned) return false;
  if (pinned.keyId && pinned.keyId !== signature.keyId) return false;
  if (pinned.publicKeyRawB64Url && pinned.publicKeyRawB64Url !== signature.publicKeyRawB64Url) return false;
  return Boolean(pinned.keyId || pinned.publicKeyRawB64Url);
}

export async function verifyPortableWorldTwinMindSignature(args: {
  bundle: WorldTwinMindBundle;
  signature: WorldTwinMindPortableSignature;
  pinned?: WorldTwinMindPinnedSignature;
  requirePinned?: boolean;
}): Promise<WorldTwinMindArtifactReadResult> {
  const payload = canonicalWorldTwinMindBundleJson(args.bundle);
  const payloadHash = await sha256Hex(payload);
  if (payloadHash !== args.signature.payloadHash) {
    return { ok: false, error: "world_twin_mind_artifact_payload_hash_mismatch" };
  }

  const pinned = pinnedSignatureMatches(args.signature, args.pinned);
  if (args.requirePinned && !pinned) {
    return { ok: false, error: "world_twin_mind_artifact_untrusted_signature" };
  }

  try {
    const publicKey = await crypto.subtle.importKey(
      "raw",
      toStrictArrayBuffer(base64UrlDecode(args.signature.publicKeyRawB64Url)),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "Ed25519",
      publicKey,
      toStrictArrayBuffer(base64UrlDecode(args.signature.signatureB64Url)),
      toStrictArrayBuffer(new TextEncoder().encode(payload)),
    );
    if (!ok) return { ok: false, error: "world_twin_mind_artifact_signature_mismatch" };
  } catch {
    return { ok: false, error: "world_twin_mind_artifact_signature_mismatch" };
  }

  return {
    ok: true,
    bundle: args.bundle,
    signature: args.signature,
    portable: true,
    trust: pinned ? "pinned-portable-ed25519" : "portable-ed25519",
  };
}

export async function readPortableWorldTwinMindArtifact(
  pngBytes: Uint8Array,
  opts?: {
    pinned?: WorldTwinMindPinnedSignature;
    requirePinned?: boolean;
  },
): Promise<WorldTwinMindArtifactReadResult> {
  const payload = readWorldTwinMindArtifactPayload(pngBytes);
  if (!payload.ok) return payload;
  if (payload.signature.algorithm !== "ed25519-jcs-v1") {
    return { ok: false, error: "world_twin_mind_artifact_invalid_signature" };
  }
  return verifyPortableWorldTwinMindSignature({
    bundle: payload.bundle,
    signature: payload.signature,
    pinned: opts?.pinned,
    requirePinned: opts?.requirePinned,
  });
}
