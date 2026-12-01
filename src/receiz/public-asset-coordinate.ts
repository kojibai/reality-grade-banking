/** Parse the exact public coordinate for a profile Original. */
export function publicProfileAssetCoordinate(id: string) {
  const match = /^profile:([a-z0-9_]{3,24}):([A-Za-z0-9_-]{1,128})$/.exec(id);
  return match ? { username: match[1]!, originalId: match[2]! } : null;
}
