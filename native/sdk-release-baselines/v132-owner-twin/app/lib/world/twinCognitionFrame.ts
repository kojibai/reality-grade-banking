import { sha256 } from "@noble/hashes/sha2.js";
import { jcsCanonicalize } from "@/app/utils/jcs";

export const WORLD_TWIN_COGNITION_FRAME_SCHEMA = "receiz.world.twin-cognition-frame.v1" as const;
export const WORLD_TWIN_RESPONSE_PROPOSAL_SCHEMA = "receiz.world.twin-response-proposal.v1" as const;

const HEX_64_RE = /^[0-9a-f]{64}$/;
const MAX_FRAME_SOURCES = 96;
const PRIVATE_MEMORY_DELIVERY_TEXT = "Private memory retained by its owner; digest-only cognition citation.";
const SOURCE_KINDS = new Set<WorldTwinCognitionSourceKind>([
  "identity",
  "persona",
  "proof-object",
  "showcase",
  "memory",
  "style",
  "world",
  "conversation",
  "policy",
]);
const SOURCE_AUTHORITIES = new Set<WorldTwinCognitionSourceAuthority>([
  "sealed-proof-object",
  "portable-twin-mind",
  "verified-held-conversation",
  "durable-local-truth",
  "authenticated-memory-snapshot",
  "authenticated-runtime-snapshot",
]);

export type WorldTwinCognitionSourceKind =
  | "identity"
  | "persona"
  | "proof-object"
  | "showcase"
  | "memory"
  | "style"
  | "world"
  | "conversation"
  | "policy";

export type WorldTwinCognitionSourceAuthority =
  | "sealed-proof-object"
  | "portable-twin-mind"
  | "verified-held-conversation"
  | "durable-local-truth"
  | "authenticated-memory-snapshot"
  | "authenticated-runtime-snapshot";

export type WorldTwinCognitionSourceInput = {
  kind: WorldTwinCognitionSourceKind;
  authority: WorldTwinCognitionSourceAuthority;
  coordinate: string;
  sourceDigest: string;
  text: string;
  priority?: number;
};

export type WorldTwinCognitionCitation = {
  kind: WorldTwinCognitionSourceKind;
  authority: WorldTwinCognitionSourceAuthority;
  coordinate: string;
  sourceDigest: string;
  excerptDigest: string;
  text: string;
  priority: number;
};

export type WorldTwinCognitionFrame = {
  schema: typeof WORLD_TWIN_COGNITION_FRAME_SCHEMA;
  frameId: string;
  owner: {
    ownerUserId: string;
    username: string;
    displayName: string;
    identityCoordinate: string;
    identityDigest: string;
  };
  branch: {
    conversationId: string;
    branchId: string;
  };
  userTurn: {
    turnId: string;
    text: string;
    turnDigest: string;
  };
  policy: {
    permissions: Record<string, boolean>;
    policyDigest: string;
    consequentialOutput: "proposal-only";
  };
  sources: WorldTwinCognitionCitation[];
  providerAuthority: "renderer-only";
  voice: {
    voiceProfileId: string | null;
    consentCoordinate: string | null;
    consentDigest: string | null;
    generatedWordsAreBiologicalSpeech: false;
  };
};

export type WorldTwinResponseProposal = {
  schema: typeof WORLD_TWIN_RESPONSE_PROPOSAL_SCHEMA;
  proposalId: string;
  frameId: string;
  responseText: string;
  responseDigest: string;
  provider: {
    source: "upstream" | "fallback" | "local";
    providerId: string | null;
    authority: "renderer-only";
  };
  groundingCitations: Array<{
    coordinate: string;
    sourceDigest: string;
    excerptDigest: string;
  }>;
  proposedActions: Array<{
    kind: string;
    label: string;
    href: string;
    authority: "proposal-only";
    admitted: false;
  }>;
  speech: {
    attribution: "generated-live-twin-performance";
    biologicalSpeakerClaim: false;
    voiceProfileId: string | null;
    consentCoordinate: string | null;
    consentDigest: string | null;
    utteranceDigest: string;
  };
};

function digest(value: unknown): string {
  const bytes = sha256(new TextEncoder().encode(typeof value === "string" ? value : jcsCanonicalize(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function sameCanonicalValue(left: unknown, right: unknown): boolean {
  return jcsCanonicalize(left) === jcsCanonicalize(right);
}

export function worldTwinCognitionDigest(value: unknown): string {
  return digest(value);
}

function required(value: string, code: string): string {
  const clean = value.trim();
  if (!clean) throw new Error(code);
  return clean;
}

function requiredDigest(value: string, code: string): string {
  const clean = value.trim().toLowerCase();
  if (!HEX_64_RE.test(clean)) throw new Error(code);
  return clean;
}

function normalizedPermissions(value: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key] === true]));
}

function normalizedSources(values: readonly WorldTwinCognitionSourceInput[]): WorldTwinCognitionCitation[] {
  if (values.length > MAX_FRAME_SOURCES) throw new Error("world_twin_cognition_source_limit");
  const byCoordinate = new Map<string, WorldTwinCognitionCitation>();
  for (const value of values) {
    const coordinate = required(value.coordinate, "world_twin_cognition_source_coordinate_required");
    const sourceDigest = requiredDigest(value.sourceDigest, "world_twin_cognition_source_digest_invalid");
    const text = required(value.text, "world_twin_cognition_source_text_required");
    const citation: WorldTwinCognitionCitation = {
      kind: value.kind,
      authority: value.authority,
      coordinate,
      sourceDigest,
      excerptDigest: digest(text),
      text,
      priority: Number.isFinite(value.priority) ? Math.trunc(value.priority ?? 0) : 0,
    };
    const current = byCoordinate.get(coordinate);
    if (current && (current.sourceDigest !== citation.sourceDigest || current.excerptDigest !== citation.excerptDigest)) {
      throw new Error("world_twin_cognition_source_conflict");
    }
    if (!current || citation.priority > current.priority) byCoordinate.set(coordinate, citation);
  }
  return Array.from(byCoordinate.values()).sort((left, right) => (
    right.priority - left.priority ||
    left.kind.localeCompare(right.kind) ||
    left.coordinate.localeCompare(right.coordinate) ||
    left.sourceDigest.localeCompare(right.sourceDigest)
  ));
}

export function buildWorldTwinCognitionFrame(input: {
  owner: {
    ownerUserId: string;
    username: string;
    displayName: string;
    identityCoordinate: string;
    identityDigest: string;
  };
  branch: { conversationId: string; branchId: string };
  userTurn: { turnId: string; text: string };
  policy: { permissions: Record<string, boolean>; consequentialOutput: "proposal-only" };
  sources: readonly WorldTwinCognitionSourceInput[];
  voice?: {
    voiceProfileId: string | null;
    consentCoordinate: string | null;
    consentDigest: string | null;
  } | null;
}): WorldTwinCognitionFrame {
  const owner = {
    ownerUserId: required(input.owner.ownerUserId, "world_twin_cognition_owner_required"),
    username: required(input.owner.username, "world_twin_cognition_username_required").toLowerCase(),
    displayName: required(input.owner.displayName, "world_twin_cognition_display_name_required"),
    identityCoordinate: required(input.owner.identityCoordinate, "world_twin_cognition_identity_coordinate_required"),
    identityDigest: requiredDigest(input.owner.identityDigest, "world_twin_cognition_identity_digest_invalid"),
  };
  const branch = {
    conversationId: required(input.branch.conversationId, "world_twin_cognition_conversation_required"),
    branchId: required(input.branch.branchId, "world_twin_cognition_branch_required"),
  };
  const userTurnText = required(input.userTurn.text, "world_twin_cognition_turn_required");
  const userTurn = {
    turnId: required(input.userTurn.turnId, "world_twin_cognition_turn_id_required"),
    text: userTurnText,
    turnDigest: digest(userTurnText),
  };
  const permissions = normalizedPermissions(input.policy.permissions);
  const policy = {
    permissions,
    policyDigest: digest({ permissions, consequentialOutput: "proposal-only" }),
    consequentialOutput: "proposal-only" as const,
  };
  const sources = normalizedSources(input.sources);
  const voiceProfileId = input.voice?.voiceProfileId?.trim() || null;
  const consentCoordinate = input.voice?.consentCoordinate?.trim() || null;
  const consentDigest = input.voice?.consentDigest
    ? requiredDigest(input.voice.consentDigest, "world_twin_cognition_voice_consent_digest_invalid")
    : null;
  if ((consentCoordinate && !consentDigest) || (!consentCoordinate && consentDigest)) {
    throw new Error("world_twin_cognition_voice_consent_incomplete");
  }
  const voice = {
    voiceProfileId,
    consentCoordinate,
    consentDigest,
    generatedWordsAreBiologicalSpeech: false as const,
  };
  const basis = {
    schema: WORLD_TWIN_COGNITION_FRAME_SCHEMA,
    owner,
    branch,
    userTurn,
    policy,
    sources,
    providerAuthority: "renderer-only" as const,
    voice,
  };
  return {
    ...basis,
    frameId: digest(basis),
  };
}

export function projectWorldTwinCognitionFrameForDelivery(
  frame: WorldTwinCognitionFrame,
): WorldTwinCognitionFrame {
  return buildWorldTwinCognitionFrame({
    owner: frame.owner,
    branch: frame.branch,
    userTurn: {
      turnId: frame.userTurn.turnId,
      text: frame.userTurn.text,
    },
    policy: frame.policy,
    sources: frame.sources.map((source) => ({
      kind: source.kind,
      authority: source.authority,
      coordinate: source.coordinate,
      sourceDigest: source.sourceDigest,
      text: source.authority === "authenticated-memory-snapshot"
        ? PRIVATE_MEMORY_DELIVERY_TEXT
        : source.text,
      priority: source.priority,
    })),
    voice: frame.voice,
  });
}

export function verifyWorldTwinCognitionFrame(value: unknown): WorldTwinCognitionFrame {
  try {
    if (!isRecord(value) || value.schema !== WORLD_TWIN_COGNITION_FRAME_SCHEMA || !HEX_64_RE.test(String(value.frameId))) {
      throw new Error("invalid");
    }
    const owner = value.owner;
    const branch = value.branch;
    const userTurn = value.userTurn;
    const policy = value.policy;
    const voice = value.voice;
    if (!isRecord(owner) || !isRecord(branch) || !isRecord(userTurn) || !isRecord(policy) || !isRecord(voice)) {
      throw new Error("invalid");
    }
    if (!isRecord(policy.permissions) || Object.values(policy.permissions).some((permission) => typeof permission !== "boolean")) {
      throw new Error("invalid");
    }
    if (!Array.isArray(value.sources)) throw new Error("invalid");
    const sources = value.sources.map((source) => {
      if (!isRecord(source) || !SOURCE_KINDS.has(source.kind as WorldTwinCognitionSourceKind) ||
          !SOURCE_AUTHORITIES.has(source.authority as WorldTwinCognitionSourceAuthority) ||
          typeof source.coordinate !== "string" || typeof source.sourceDigest !== "string" ||
          typeof source.text !== "string" || typeof source.priority !== "number" || !Number.isFinite(source.priority)) {
        throw new Error("invalid");
      }
      return {
        kind: source.kind as WorldTwinCognitionSourceKind,
        authority: source.authority as WorldTwinCognitionSourceAuthority,
        coordinate: source.coordinate,
        sourceDigest: source.sourceDigest,
        text: source.text,
        priority: source.priority,
      };
    });
    const rebuilt = buildWorldTwinCognitionFrame({
      owner: {
        ownerUserId: String(owner.ownerUserId ?? ""),
        username: String(owner.username ?? ""),
        displayName: String(owner.displayName ?? ""),
        identityCoordinate: String(owner.identityCoordinate ?? ""),
        identityDigest: String(owner.identityDigest ?? ""),
      },
      branch: {
        conversationId: String(branch.conversationId ?? ""),
        branchId: String(branch.branchId ?? ""),
      },
      userTurn: {
        turnId: String(userTurn.turnId ?? ""),
        text: String(userTurn.text ?? ""),
      },
      policy: {
        permissions: policy.permissions as Record<string, boolean>,
        consequentialOutput: policy.consequentialOutput === "proposal-only" ? "proposal-only" : (() => { throw new Error("invalid"); })(),
      },
      sources,
      voice: {
        voiceProfileId: voice.voiceProfileId === null ? null : String(voice.voiceProfileId ?? ""),
        consentCoordinate: voice.consentCoordinate === null ? null : String(voice.consentCoordinate ?? ""),
        consentDigest: voice.consentDigest === null ? null : String(voice.consentDigest ?? ""),
      },
    });
    if (!sameCanonicalValue(value, rebuilt)) throw new Error("invalid");
    return rebuilt;
  } catch {
    throw new Error("world_twin_cognition_frame_invalid");
  }
}

export function buildWorldTwinResponseProposal(input: {
  frame: WorldTwinCognitionFrame;
  responseText: string;
  provider: { source: "upstream" | "fallback" | "local"; providerId?: string | null };
  proposedActions?: Array<{ kind: string; label: string; href: string }>;
}): WorldTwinResponseProposal {
  const responseText = required(input.responseText, "world_twin_response_text_required");
  const responseDigest = digest(responseText);
  const provider = {
    source: input.provider.source,
    providerId: input.provider.providerId?.trim() || null,
    authority: "renderer-only" as const,
  };
  const groundingCitations = input.frame.sources.map((source) => ({
    coordinate: source.coordinate,
    sourceDigest: source.sourceDigest,
    excerptDigest: source.excerptDigest,
  }));
  const proposedActions = (input.proposedActions ?? []).map((action) => ({
    kind: required(action.kind, "world_twin_response_action_kind_required"),
    label: required(action.label, "world_twin_response_action_label_required"),
    href: required(action.href, "world_twin_response_action_href_required"),
    authority: "proposal-only" as const,
    admitted: false as const,
  }));
  const speech = {
    attribution: "generated-live-twin-performance" as const,
    biologicalSpeakerClaim: false as const,
    voiceProfileId: input.frame.voice.voiceProfileId,
    consentCoordinate: input.frame.voice.consentCoordinate,
    consentDigest: input.frame.voice.consentDigest,
    utteranceDigest: responseDigest,
  };
  const basis = {
    schema: WORLD_TWIN_RESPONSE_PROPOSAL_SCHEMA,
    frameId: input.frame.frameId,
    responseText,
    responseDigest,
    provider,
    groundingCitations,
    proposedActions,
    speech,
  };
  return { ...basis, proposalId: digest(basis) };
}

export function verifyWorldTwinResponseProposal(input: {
  frame: unknown;
  proposal: unknown;
}): WorldTwinResponseProposal {
  try {
    const frame = verifyWorldTwinCognitionFrame(input.frame);
    const value = input.proposal;
    if (!isRecord(value) || value.schema !== WORLD_TWIN_RESPONSE_PROPOSAL_SCHEMA || !isRecord(value.provider) ||
        !Array.isArray(value.proposedActions) || typeof value.responseText !== "string") {
      throw new Error("invalid");
    }
    const providerSource = value.provider.source;
    if (providerSource !== "upstream" && providerSource !== "fallback" && providerSource !== "local") {
      throw new Error("invalid");
    }
    const proposedActions = value.proposedActions.map((action) => {
      if (!isRecord(action) || typeof action.kind !== "string" || typeof action.label !== "string" || typeof action.href !== "string") {
        throw new Error("invalid");
      }
      return { kind: action.kind, label: action.label, href: action.href };
    });
    const rebuilt = buildWorldTwinResponseProposal({
      frame,
      responseText: value.responseText,
      provider: {
        source: providerSource,
        providerId: value.provider.providerId === null ? null : String(value.provider.providerId ?? ""),
      },
      proposedActions,
    });
    if (!sameCanonicalValue(value, rebuilt)) throw new Error("invalid");
    return rebuilt;
  } catch {
    throw new Error("world_twin_response_proposal_invalid");
  }
}

export function worldTwinCognitionFramePromptLines(frame: WorldTwinCognitionFrame): string[] {
  return [
    `Cognition frame: ${frame.frameId}`,
    `Active branch: ${frame.branch.conversationId} / ${frame.branch.branchId}`,
    `Provider authority: ${frame.providerAuthority}`,
    `Consequential output boundary: ${frame.policy.consequentialOutput}`,
    `Grounding citations (${frame.sources.length}):`,
    ...frame.sources.map((source) => (
      `[source:${source.coordinate}:${source.sourceDigest}:${source.excerptDigest}] ${source.text}`
    )),
  ];
}


/** Prompt display sections only. Retain every exact canonical line, fencing
 * the current runtime avatar citation with causal frame/branch metadata. */
export function worldTwinCognitionFramePromptSections(frame: WorldTwinCognitionFrame): {grounding: string[]; turn: string[]} {
  const lines = worldTwinCognitionFramePromptLines(frame);
  const grounding = lines.slice(2, 5), avatar: string[] = [];
  frame.sources.forEach((source, index) => {
    const section = source.kind === "identity" && source.authority === "authenticated-runtime-snapshot" && source.coordinate.startsWith("world-avatar:") ? avatar : grounding;
    section.push(lines[index + 5]);
  });
  return {grounding, turn: [...avatar, ...lines.slice(0, 2)]};
}
