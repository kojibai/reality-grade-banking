"use client";

import {
  DURABLE_LOCAL_TRUTH_RANK,
  readDurableLocalTruthItem,
  writeDurableLocalTruthItem,
} from "@/app/lib/runtime/localTruthStore";
import {
  type WorldTwinMindBundle,
  type WorldTwinMindPortableSignature,
} from "@/app/lib/world/twinMindArtifact";
import type { TwinCharacterVector } from "@/app/lib/world/twinCharacterProjection";
import {
  worldTwinCognitionDigest,
  type WorldTwinCognitionSourceInput,
} from "@/app/lib/world/twinCognitionFrame";

export const LOCAL_TWIN_MIND_REGISTER_SCHEMA = "receiz.world.local-twin-register.v1";
export const LOCAL_TWIN_MIND_REGISTER_STORAGE_PREFIX = "receiz.world.local-twin-register";

export type LocalTwinMindAdmission = "pinned-portable-signature" | "portable-signature";
export type LocalTwinMindOutputAuthority = "augmentation-only";
export type LocalTwinMindCognitionSource = WorldTwinCognitionSourceInput & {
  authority: "portable-twin-mind";
  priority: number;
};

export type LocalTwinMindRegister = {
  schema: typeof LOCAL_TWIN_MIND_REGISTER_SCHEMA;
  version: 1;
  admittedAtMs: number;
  rank: number;
  admission: LocalTwinMindAdmission;
  outputAuthority: LocalTwinMindOutputAuthority;
  sourceDepth: number;
  owner: {
    userId: string;
    username: string;
    displayName: string;
  };
  bundle: {
    bundleId: string;
    exportedAt: string;
    payloadHash: string;
  };
  signature: {
    algorithm: "ed25519-jcs-v1";
    keyId: string;
    publicKeyRawB64Url: string;
    signedAt: string;
  };
  voice: {
    voiceProfileId: string | null;
    sampleCoordinate: string;
    sampleDigest: string | null;
    sampleMime: string | null;
    sampleByteLength: number | null;
    consentDigest: string;
  } | null;
  profile: {
    bio: string | null;
    profilePath: string;
    worldPath: string;
    avatarImageUrl: string | null;
  };
  agent: {
    displayName: string;
    systemPersona: string;
    memoryScope: string;
    capabilities: string[];
    policy: Record<string, unknown>;
  } | null;
  character: {
    genomeHash: string;
    sourceTwinBundlePayloadHash: string;
    knownKaiHead: string;
    projectionModel: string;
    motionSeed: string;
    artifactCount: number;
    baseline?: TwinCharacterVector;
  } | null;
  proofBrain: {
    subjectId: string;
    subjectHead: string;
    showcaseHead: string;
    objectCount: string;
    objectMerkleRoot: string;
    indexRoot: string;
    completeHistoryContentAddress: string;
    registryDigest: string;
    reducerDigest: string;
    indexIsProofAuthority: false;
  } | null;
  registerHead: {
    presenceUpdatedAt: string | null;
    avatarUpdatedAt: string | null;
    lastMemoryAt: string | null;
    lastReceiptAt: string | null;
    showcaseItems: number;
    memoryEntries: number;
    receipts: number;
  };
  grounding: {
    showcase: string[];
    memory: string[];
    receipts: string[];
    world: string[];
  };
  cognitionSources: LocalTwinMindCognitionSource[];
};

function compactText(value: string | null | undefined, maxChars: number): string {
  const compact = (value ?? "").replace(/\s+/g, " ").trim();
  if (!compact) return "";
  return compact.length > maxChars ? `${compact.slice(0, maxChars - 3).trimEnd()}...` : compact;
}

function storageOwnerKey(owner: { userId: string; username: string }): string {
  const user = owner.userId.trim() || owner.username.trim().toLowerCase() || "unknown";
  return user.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "unknown";
}

export function localTwinMindRegisterStorageKey(owner: { userId: string; username: string }): string {
  return `${LOCAL_TWIN_MIND_REGISTER_STORAGE_PREFIX}.${storageOwnerKey(owner)}.v1`;
}

function localTwinMindRegisterStorageKeys(owner: { userId: string; username: string }): string[] {
  const keys = [
    localTwinMindRegisterStorageKey(owner),
    localTwinMindRegisterStorageKey({ userId: "", username: owner.username }),
  ];
  return [...new Set(keys)];
}

function maxIso(values: Array<string | null | undefined>): string | null {
  const sorted = values.filter((value): value is string => Boolean(value?.trim())).sort();
  return sorted.at(-1) ?? null;
}

function sourceDepthForBundle(bundle: WorldTwinMindBundle): number {
  const committedProofObjectCount = Number(bundle.proofBrain?.objectCount ?? bundle.showcase.items.length);
  return (
    1 +
    (bundle.agent ? 1 : 0) +
    (bundle.avatar.current ? 1 : 0) +
    (bundle.avatar.voiceSample ? 1 : 0) +
    (bundle.world.presence ? 1 : 0) +
    (Number.isSafeInteger(committedProofObjectCount) ? committedProofObjectCount : bundle.showcase.items.length) +
    bundle.showcase.corpus.length +
    bundle.memory.entries.length +
    bundle.world.receipts.length +
    bundle.world.ventures.length +
    bundle.world.districts.length +
    (bundle.character ? 1 + bundle.character.genome.evidence.artifactCount : 0)
  );
}

function signatureMatchesPinned(
  signature: WorldTwinMindPortableSignature,
  pinned: { keyId?: string; publicKeyRawB64Url?: string } | undefined,
): boolean {
  if (!pinned) return false;
  if (pinned.keyId && pinned.keyId !== signature.keyId) return false;
  if (pinned.publicKeyRawB64Url && pinned.publicKeyRawB64Url !== signature.publicKeyRawB64Url) return false;
  return Boolean(pinned.keyId || pinned.publicKeyRawB64Url);
}

function buildGrounding(bundle: WorldTwinMindBundle): LocalTwinMindRegister["grounding"] {
  const showcase = bundle.showcase.items
    .slice(0, 48)
    .map((item) => compactText(`${item.title} [${item.mediaKind}] ${item.summary}`, 360))
    .filter(Boolean);
  const memory = bundle.memory.entries
    .slice(-80)
    .map((entry) => compactText(`${entry.role}: ${entry.body}`, 420))
    .filter(Boolean);
  const receipts = bundle.world.receipts
    .slice(-40)
    .map((receipt) => compactText(`${receipt.createdAt} ${receipt.kind}: ${receipt.actionLabel} (${receipt.truthLayer})`, 240))
    .filter(Boolean);
  const world = [
    bundle.world.presence
      ? compactText(`Presence ${bundle.world.presence.districtSlug}: ${bundle.world.presence.activity}`, 260)
      : "",
    ...bundle.world.ventures.slice(0, 24).map((venture) =>
      compactText(`Venture ${venture.title} in ${venture.districtSlug}: ${venture.summary}`, 320),
    ),
    ...bundle.world.districts.slice(0, 24).map((district) =>
      compactText(`District ${district.title} (${district.slug}) access ${district.publicAccess}, mode ${district.economicMode}`, 220),
    ),
  ].filter(Boolean);

  return { showcase, memory, receipts, world };
}

function buildCognitionSources(
  bundle: WorldTwinMindBundle,
  payloadHash: string,
): LocalTwinMindCognitionSource[] {
  const base = `twin-mind:${bundle.bundleId}:${payloadHash}`;
  const sources: LocalTwinMindCognitionSource[] = [{
    kind: "identity",
    authority: "portable-twin-mind",
    coordinate: `${base}#owner`,
    sourceDigest: worldTwinCognitionDigest(bundle.owner),
    text: compactText(`${bundle.owner.displayName} (@${bundle.owner.username}) ${bundle.owner.bio ?? ""}`, 720),
    priority: 120,
  }];
  if (bundle.agent) {
    sources.push({
      kind: "persona",
      authority: "portable-twin-mind",
      coordinate: `${base}#agent`,
      sourceDigest: worldTwinCognitionDigest(bundle.agent),
      text: compactText(`${bundle.agent.displayName}: ${bundle.agent.systemPersona}`, 900),
      priority: 115,
    });
  }
  if (bundle.proofBrain) {
    sources.push({
      kind: "proof-object",
      authority: "portable-twin-mind",
      coordinate: `${base}#proof-brain:${bundle.proofBrain.subjectHead}`,
      sourceDigest: bundle.proofBrain.registryDigest,
      text: compactText(
        `Complete proof brain ${bundle.proofBrain.objectCount} objects at ${bundle.proofBrain.subjectHead}; primary objects resolve through ${bundle.proofBrain.completeHistoryContentAddress}.`,
        900,
      ),
      priority: 110,
    });
  }
  bundle.showcase.items.slice(0, 64).forEach((item, index) => {
    sources.push({
      kind: "showcase",
      authority: "portable-twin-mind",
      coordinate: `${base}#showcase/${index}/${item.id}`,
      sourceDigest: worldTwinCognitionDigest(item),
      text: compactText(`${item.title} [${item.mediaKind}] ${item.summary}`, 720),
      priority: 95,
    });
  });
  bundle.showcase.corpus.slice(0, 64).forEach((text, index) => {
    sources.push({
      kind: "showcase",
      authority: "portable-twin-mind",
      coordinate: `${base}#showcase-corpus/${index}`,
      sourceDigest: worldTwinCognitionDigest(text),
      text: compactText(text, 720),
      priority: 88,
    });
  });
  bundle.memory.entries.slice(-80).forEach((entry, index) => {
    sources.push({
      kind: entry.role === "user" ? "style" : "memory",
      authority: "portable-twin-mind",
      coordinate: `${base}#memory/${index}`,
      sourceDigest: worldTwinCognitionDigest(entry),
      text: compactText(`${entry.role}: ${entry.body}`, 900),
      priority: entry.role === "user" ? 100 : 102,
    });
  });
  bundle.world.receipts.slice(-40).forEach((receipt, index) => {
    sources.push({
      kind: "world",
      authority: "portable-twin-mind",
      coordinate: `${base}#receipt/${index}`,
      sourceDigest: worldTwinCognitionDigest(receipt),
      text: compactText(`${receipt.createdAt} ${receipt.kind}: ${receipt.actionLabel} (${receipt.truthLayer})`, 600),
      priority: 86,
    });
  });
  if (bundle.world.presence) {
    sources.push({
      kind: "world",
      authority: "portable-twin-mind",
      coordinate: `${base}#presence`,
      sourceDigest: worldTwinCognitionDigest(bundle.world.presence),
      text: compactText(`Presence ${bundle.world.presence.districtSlug}: ${bundle.world.presence.activity}`, 600),
      priority: 84,
    });
  }
  bundle.world.ventures.slice(0, 24).forEach((venture, index) => {
    sources.push({
      kind: "world",
      authority: "portable-twin-mind",
      coordinate: `${base}#venture/${index}`,
      sourceDigest: worldTwinCognitionDigest(venture),
      text: compactText(`Venture ${venture.title} in ${venture.districtSlug}: ${venture.summary}`, 720),
      priority: 82,
    });
  });
  bundle.world.districts.slice(0, 24).forEach((district, index) => {
    sources.push({
      kind: "world",
      authority: "portable-twin-mind",
      coordinate: `${base}#district/${index}`,
      sourceDigest: worldTwinCognitionDigest(district),
      text: compactText(`District ${district.title} (${district.slug}) access ${district.publicAccess}, mode ${district.economicMode}`, 600),
      priority: 75,
    });
  });
  return sources.filter((source) => Boolean(source.text));
}

function legacyCognitionSources(register: Pick<LocalTwinMindRegister, "bundle" | "grounding">): LocalTwinMindCognitionSource[] {
  const lines = [
    ...register.grounding.memory.map((text) => ({ kind: "memory" as const, text, priority: 90 })),
    ...register.grounding.showcase.map((text) => ({ kind: "showcase" as const, text, priority: 85 })),
    ...register.grounding.receipts.map((text) => ({ kind: "world" as const, text, priority: 80 })),
    ...register.grounding.world.map((text) => ({ kind: "world" as const, text, priority: 75 })),
  ];
  return lines.map((line, index) => ({
    kind: line.kind,
    authority: "portable-twin-mind",
    coordinate: `twin-mind:${register.bundle.bundleId}:${register.bundle.payloadHash}#legacy/${index}`,
    sourceDigest: worldTwinCognitionDigest(line.text),
    text: line.text,
    priority: line.priority,
  }));
}

export function buildLocalTwinMindRegister(args: {
  bundle: WorldTwinMindBundle;
  signature: WorldTwinMindPortableSignature;
  pinned?: { keyId?: string; publicKeyRawB64Url?: string };
  nowMs?: number;
}): LocalTwinMindRegister {
  if (args.signature.algorithm !== "ed25519-jcs-v1") {
    throw new Error("local_twin_mind_register_portable_signature_required");
  }
  const pinned = signatureMatchesPinned(args.signature, args.pinned);
  const avatarImageUrl = args.bundle.avatar.current?.avatarImageUrl ?? null;
  const sourceDepth = sourceDepthForBundle(args.bundle);
  const voiceProfileId = args.bundle.avatar.current?.voiceProfileId?.trim() || null;
  const voiceSample = args.bundle.avatar.voiceSample;
  const voiceCoordinate = voiceSample
    ? `twin-mind:${args.bundle.bundleId}:${args.signature.payloadHash}#voice-sample`
    : voiceProfileId
      ? `twin-mind:${args.bundle.bundleId}:${args.signature.payloadHash}#voice-profile:${voiceProfileId}`
      : null;

  return {
    schema: LOCAL_TWIN_MIND_REGISTER_SCHEMA,
    version: 1,
    admittedAtMs: args.nowMs ?? Date.now(),
    rank: pinned ? DURABLE_LOCAL_TRUTH_RANK.verifiedRegisterBlock : DURABLE_LOCAL_TRUTH_RANK.deterministicSnapshot,
    admission: pinned ? "pinned-portable-signature" : "portable-signature",
    outputAuthority: "augmentation-only",
    sourceDepth,
    owner: {
      userId: args.bundle.owner.userId,
      username: args.bundle.owner.username,
      displayName: args.bundle.owner.displayName,
    },
    bundle: {
      bundleId: args.bundle.bundleId,
      exportedAt: args.bundle.exportedAt,
      payloadHash: args.signature.payloadHash,
    },
    signature: {
      algorithm: "ed25519-jcs-v1",
      keyId: args.signature.keyId,
      publicKeyRawB64Url: args.signature.publicKeyRawB64Url,
      signedAt: args.signature.signedAt,
    },
    voice: voiceCoordinate
      ? {
          voiceProfileId,
          sampleCoordinate: voiceCoordinate,
          sampleDigest: voiceSample?.sha256 ?? null,
          sampleMime: voiceSample?.mime ?? null,
          sampleByteLength: voiceSample?.byteLength ?? null,
          consentDigest: args.signature.payloadHash,
        }
      : null,
    profile: {
      bio: args.bundle.owner.bio,
      profilePath: args.bundle.owner.profilePath,
      worldPath: args.bundle.owner.worldPath,
      avatarImageUrl,
    },
    agent: args.bundle.agent
      ? {
          displayName: args.bundle.agent.displayName,
          systemPersona: args.bundle.agent.systemPersona,
          memoryScope: args.bundle.agent.memoryScope,
          capabilities: [...args.bundle.agent.capabilities],
          policy: args.bundle.agent.policy,
        }
      : null,
    character: args.bundle.character
      ? {
          genomeHash: args.bundle.character.genome.genomeHash,
          sourceTwinBundlePayloadHash:
            args.bundle.character.genome.sourceTwinBundlePayloadHash,
          knownKaiHead: args.bundle.character.genome.knownKaiHead,
          projectionModel: args.bundle.character.genome.projectionModel,
          motionSeed: args.bundle.character.genome.motionSeed,
          artifactCount: args.bundle.character.genome.evidence.artifactCount,
          baseline: args.bundle.character.genome.baseline,
        }
      : null,
    proofBrain: args.bundle.proofBrain
      ? {
          subjectId: args.bundle.proofBrain.subjectId,
          subjectHead: args.bundle.proofBrain.subjectHead,
          showcaseHead: args.bundle.proofBrain.showcaseHead,
          objectCount: args.bundle.proofBrain.objectCount,
          objectMerkleRoot: args.bundle.proofBrain.objectMerkleRoot,
          indexRoot: args.bundle.proofBrain.indexRoot,
          completeHistoryContentAddress: args.bundle.proofBrain.completeHistoryContentAddress,
          registryDigest: args.bundle.proofBrain.registryDigest,
          reducerDigest: args.bundle.proofBrain.reducerDigest,
          indexIsProofAuthority: false,
        }
      : null,
    registerHead: {
      presenceUpdatedAt: args.bundle.world.presence?.updatedAt ?? null,
      avatarUpdatedAt: args.bundle.avatar.current?.updatedAt ?? null,
      lastMemoryAt: maxIso(args.bundle.memory.entries.map((entry) => entry.createdAt)),
      lastReceiptAt: maxIso(args.bundle.world.receipts.map((receipt) => receipt.createdAt)),
      showcaseItems: Number(args.bundle.proofBrain?.objectCount ?? args.bundle.showcase.items.length),
      memoryEntries: args.bundle.memory.entries.length,
      receipts: args.bundle.world.receipts.length,
    },
    grounding: buildGrounding(args.bundle),
    cognitionSources: buildCognitionSources(args.bundle, args.signature.payloadHash),
  };
}

function parseLocalTwinMindRegister(raw: string): LocalTwinMindRegister | null {
  try {
    const parsed = JSON.parse(raw) as Partial<LocalTwinMindRegister> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.schema !== LOCAL_TWIN_MIND_REGISTER_SCHEMA) return null;
    if (parsed.version !== 1) return null;
    if (!Number.isFinite(parsed.admittedAtMs)) return null;
    if (!Number.isFinite(parsed.rank)) return null;
    if (!Number.isFinite(parsed.sourceDepth)) return null;
    if (parsed.outputAuthority !== "augmentation-only") return null;
    if (!parsed.owner || !parsed.bundle || !parsed.signature || !parsed.registerHead || !parsed.grounding) return null;
    const register = {
      ...(parsed as LocalTwinMindRegister),
      character: parsed.character ?? null,
      proofBrain: parsed.proofBrain ?? null,
      voice: parsed.voice ?? null,
    };
    return {
      ...register,
      cognitionSources: Array.isArray(parsed.cognitionSources)
        ? parsed.cognitionSources
        : legacyCognitionSources(register),
    };
  } catch {
    return null;
  }
}

export function mergeLocalTwinMindRegister(
  current: LocalTwinMindRegister | null,
  next: LocalTwinMindRegister,
): LocalTwinMindRegister {
  if (!current) return next;
  if (current.rank > next.rank) return current;
  if (current.rank === next.rank && current.sourceDepth > next.sourceDepth) return current;
  if (current.rank === next.rank && current.sourceDepth === next.sourceDepth) {
    const currentStamp = `${current.bundle.exportedAt}:${current.admittedAtMs}`;
    const nextStamp = `${next.bundle.exportedAt}:${next.admittedAtMs}`;
    return nextStamp >= currentStamp ? next : current;
  }
  return next;
}

export function readLocalTwinMindRegister(owner: { userId: string; username: string }): LocalTwinMindRegister | null {
  for (const key of localTwinMindRegisterStorageKeys(owner)) {
    const raw = readDurableLocalTruthItem(key);
    const parsed = raw ? parseLocalTwinMindRegister(raw) : null;
    if (parsed) return parsed;
  }
  return null;
}

/** A handle may have belonged to a different owner. Never use that owner's
 * private context when the selected account has no admitted Mind of its own. */
export function readOwnedTwinMind(owner: { userId: string; username: string }): LocalTwinMindRegister | null {
  if (!owner.userId) return null;
  const register = readLocalTwinMindRegister(owner);
  return register?.owner.userId === owner.userId ? register : null;
}

export function writeLocalTwinMindRegister(register: LocalTwinMindRegister): LocalTwinMindRegister {
  const current = readOwnedTwinMind(register.owner);
  const merged = mergeLocalTwinMindRegister(current, register);
  const serialized = JSON.stringify(merged);
  for (const key of localTwinMindRegisterStorageKeys(register.owner)) {
    writeDurableLocalTruthItem(key, serialized, {
      rank: merged.rank,
      source: "local-twin-mind-register",
      allowSameRankOverwrite: true,
    });
  }
  return merged;
}
