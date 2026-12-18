export function crystalObjectOrigin(value: string): string {
  const url = new URL(value);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("PROFILE_SHOWCASE_CRYSTAL_ORIGIN_INVALID");
  }
  return url.origin;
}
