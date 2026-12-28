export const WORLD_TWIN_PORTRAIT_ATLAS_SCHEMA =
  "receiz.world.twin-portrait-atlas.v1" as const;

export const WORLD_TWIN_ATLAS_LIMITS = {
  landmarkDriftMax: 0.018,
  colorDeltaMax: 6.5,
  seamScoreMax: 0.08,
  identitySimilarityMin: 0.94,
  encodedBytesMax: 2_500_000,
} as const;

export const WORLD_TWIN_EYE_STATES = ["open", "half", "closed"] as const;
export const WORLD_TWIN_MOUTH_STATES = [
  "neutral",
  "closed",
  "wide",
  "round",
  "labial",
  "dental",
  "bite",
] as const;

export type WorldTwinEyeState = (typeof WORLD_TWIN_EYE_STATES)[number];
export type WorldTwinMouthState = (typeof WORLD_TWIN_MOUTH_STATES)[number];
export type WorldTwinPortraitAtlasRegion = "eyes" | "mouth";
export type WorldTwinPortraitAtlasState = WorldTwinEyeState | WorldTwinMouthState;

export type WorldTwinPortraitAtlasRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type WorldTwinPortraitAtlasCell = {
  region: WorldTwinPortraitAtlasRegion;
  state: WorldTwinPortraitAtlasState;
  atlasRect: WorldTwinPortraitAtlasRect;
  sourceRegion: WorldTwinPortraitAtlasRect;
  sha256: string;
};

export type WorldTwinPortraitAtlasManifest = {
  schema: typeof WORLD_TWIN_PORTRAIT_ATLAS_SCHEMA;
  version: 1;
  atlasId: string;
  canonicalPortraitHash: string;
  featureMap: {
    authority: "canonical-twin-feature-map";
    sha256: string;
  };
  neutralIdentity: {
    state: "neutral";
    canonicalPortraitHash: string;
    sha256: string;
  };
  asset: {
    url: string;
    sha256: string;
    widthPx: number;
    heightPx: number;
    encodedBytes: number;
  };
  cells: WorldTwinPortraitAtlasCell[];
  evidence: {
    landmarkDrift: number;
    colorDelta: number;
    seamScore: number;
    identitySimilarity: number;
  };
};

const SHA256_HEX = /^[0-9a-f]{64}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNormalizedRect(value: unknown): value is WorldTwinPortraitAtlasRect {
  if (!isRecord(value)) return false;
  const { x, y, width, height } = value;
  if (![x, y, width, height].every(isFiniteNumber)) return false;
  return (
    (x as number) >= 0 &&
    (y as number) >= 0 &&
    (width as number) > 0 &&
    (height as number) > 0 &&
    (x as number) + (width as number) <= 1 &&
    (y as number) + (height as number) <= 1
  );
}

function isEyeState(value: unknown): value is WorldTwinEyeState {
  return WORLD_TWIN_EYE_STATES.includes(value as WorldTwinEyeState);
}

function isMouthState(value: unknown): value is WorldTwinMouthState {
  return WORLD_TWIN_MOUTH_STATES.includes(value as WorldTwinMouthState);
}

function isAtlasCell(value: unknown): value is WorldTwinPortraitAtlasCell {
  if (!isRecord(value) || !SHA256_HEX.test(String(value.sha256 ?? ""))) {
    return false;
  }
  if (!isNormalizedRect(value.atlasRect) || !isNormalizedRect(value.sourceRegion)) {
    return false;
  }
  if (value.region === "eyes") return isEyeState(value.state);
  if (value.region === "mouth") return isMouthState(value.state);
  return false;
}

function hasExactStates(
  cells: readonly WorldTwinPortraitAtlasCell[],
  region: WorldTwinPortraitAtlasRegion,
  expected: readonly string[],
): boolean {
  const states = cells
    .filter((cell) => cell.region === region)
    .map((cell) => cell.state);
  return (
    states.length === expected.length &&
    new Set(states).size === expected.length &&
    expected.every((state) => states.includes(state as WorldTwinPortraitAtlasState))
  );
}

export function parseWorldTwinPortraitAtlasManifest(
  value: unknown,
): WorldTwinPortraitAtlasManifest | null {
  if (!isRecord(value)) return null;
  if (value.schema !== WORLD_TWIN_PORTRAIT_ATLAS_SCHEMA || value.version !== 1) {
    return null;
  }
  if (typeof value.atlasId !== "string" || !value.atlasId.trim()) return null;
  if (!SHA256_HEX.test(String(value.canonicalPortraitHash ?? ""))) return null;
  if (!isRecord(value.featureMap)) return null;
  if (value.featureMap.authority !== "canonical-twin-feature-map") return null;
  if (!SHA256_HEX.test(String(value.featureMap.sha256 ?? ""))) return null;
  if (!isRecord(value.neutralIdentity)) return null;
  if (value.neutralIdentity.state !== "neutral") return null;
  if (
    value.neutralIdentity.canonicalPortraitHash !== value.canonicalPortraitHash ||
    !SHA256_HEX.test(String(value.neutralIdentity.sha256 ?? ""))
  ) {
    return null;
  }
  if (!isRecord(value.asset)) return null;
  if (typeof value.asset.url !== "string" || !value.asset.url.trim()) return null;
  if (!SHA256_HEX.test(String(value.asset.sha256 ?? ""))) return null;
  if (
    !Number.isInteger(value.asset.widthPx) ||
    (value.asset.widthPx as number) <= 0 ||
    !Number.isInteger(value.asset.heightPx) ||
    (value.asset.heightPx as number) <= 0 ||
    !Number.isInteger(value.asset.encodedBytes) ||
    (value.asset.encodedBytes as number) <= 0 ||
    (value.asset.encodedBytes as number) > WORLD_TWIN_ATLAS_LIMITS.encodedBytesMax
  ) {
    return null;
  }
  if (!Array.isArray(value.cells) || !value.cells.every(isAtlasCell)) return null;
  if (!hasExactStates(value.cells, "eyes", WORLD_TWIN_EYE_STATES)) return null;
  if (!hasExactStates(value.cells, "mouth", WORLD_TWIN_MOUTH_STATES)) return null;
  if (!isRecord(value.evidence)) return null;
  const { landmarkDrift, colorDelta, seamScore, identitySimilarity } = value.evidence;
  if (![landmarkDrift, colorDelta, seamScore, identitySimilarity].every(isFiniteNumber)) {
    return null;
  }
  if (
    (landmarkDrift as number) < 0 ||
    (landmarkDrift as number) > WORLD_TWIN_ATLAS_LIMITS.landmarkDriftMax ||
    (colorDelta as number) < 0 ||
    (colorDelta as number) > WORLD_TWIN_ATLAS_LIMITS.colorDeltaMax ||
    (seamScore as number) < 0 ||
    (seamScore as number) > WORLD_TWIN_ATLAS_LIMITS.seamScoreMax ||
    (identitySimilarity as number) < WORLD_TWIN_ATLAS_LIMITS.identitySimilarityMin ||
    (identitySimilarity as number) > 1
  ) {
    return null;
  }
  return value as WorldTwinPortraitAtlasManifest;
}

export function admitsWorldTwinPortraitAtlas(
  value: unknown,
  expectedIdentity?: {
    canonicalPortraitHash: string;
    featureMapHash?: string;
  },
): boolean {
  const manifest = parseWorldTwinPortraitAtlasManifest(value);
  if (!manifest) return false;
  if (
    expectedIdentity?.canonicalPortraitHash &&
    manifest.canonicalPortraitHash.toLowerCase() !==
      expectedIdentity.canonicalPortraitHash.toLowerCase()
  ) {
    return false;
  }
  if (
    expectedIdentity?.featureMapHash &&
    manifest.featureMap.sha256.toLowerCase() !==
      expectedIdentity.featureMapHash.toLowerCase()
  ) {
    return false;
  }
  return true;
}

export function resolveWorldTwinPortraitAtlasCell(
  value: unknown,
  region: WorldTwinPortraitAtlasRegion,
  state: WorldTwinPortraitAtlasState,
): WorldTwinPortraitAtlasCell | null {
  const manifest = parseWorldTwinPortraitAtlasManifest(value);
  if (!manifest) return null;
  return (
    manifest.cells.find(
      (cell) => cell.region === region && cell.state === state,
    ) ?? null
  );
}
