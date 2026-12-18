import { constants } from "node:fs";
import { link, lstat, mkdir, mkdtemp, open, realpath, rename, rm, statfs } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { crystalObjectOrigin } from "./crystalNodeCoordinates.js";

type LocalSelection = Readonly<{ mode: "local"; sourceDirectory: string; publicOrigin: string }>;
type HostedSelection = Readonly<{ mode: "hosted"; baseUrl: string }>;
export type ReceizCrystalNodeSelection = LocalSelection | HostedSelection;
export type ReceizCrystalNodeSetupInput = (LocalSelection & Readonly<{ createSourceDirectory?: boolean }>) | HostedSelection;
export type ReceizCrystalNodeSetupOptions = Readonly<{ fetchImpl?: typeof fetch; signal?: AbortSignal }>;
export type ReceizCrystalNodeSetupResult =
  | Readonly<{ status: "prepared"; selection: LocalSelection; directory: "created" | "existing" }>
  | Readonly<{ status: "reachable" | "unavailable"; selection: HostedSelection }>;

const privateDirectoryRequired = "CRYSTAL_PRIVATE_DURABLE_DIRECTORY_REQUIRED";

async function syncDirectory(directory: string): Promise<void> {
  const folder = await open(directory, constants.O_RDONLY | (constants.O_DIRECTORY ?? 0) | (constants.O_NOFOLLOW ?? 0));
  try { await folder.sync(); } finally { await folder.close(); }
}

async function checkSourceFilesystem(directory: string): Promise<void> {
  const scratch = await mkdtemp(join(directory, ".crystal-setup-"));
  try {
    const name = join(scratch, "source"), linked = join(scratch, "linked");
    const file = await open(name, "wx", 0o600);
    try {
      await file.writeFile("Receiz Crystal filesystem check\n");
      await file.sync();
    } finally { await file.close(); }
    await link(name, linked);
    await rename(linked, join(scratch, "renamed"));
    await syncDirectory(scratch);
    const capacity = await statfs(directory);
    if (!Number.isSafeInteger(capacity.files) || capacity.files < 1
      || !Number.isSafeInteger(capacity.ffree) || capacity.ffree < 0
      || !Number.isSafeInteger(capacity.bsize) || capacity.bsize < 1
      || !Number.isSafeInteger(capacity.bavail) || capacity.bavail < 0) {
      throw new Error("CRYSTAL_BYTE_CAPACITY_STATFS_UNAVAILABLE");
    }
  } finally { await rm(scratch, { recursive: true, force: true }); }
}

function setupOrigin(input: string): string {
  try { return crystalObjectOrigin(input); }
  catch { throw new Error("CRYSTAL_ORIGIN_INVALID"); }
}

async function checkHealth(url: string, options: ReceizCrystalNodeSetupOptions): Promise<boolean> {
  const timeout = AbortSignal.timeout(5000);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  try {
    signal.throwIfAborted();
    const response = await (options.fetchImpl ?? fetch)(url, {
      method: "GET", headers: { Accept: "application/json" }, credentials: "omit", redirect: "error", cache: "no-store", signal,
    });
    if (response.status !== 200 || response.redirected || (response.url && response.url !== url)
      || response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json" || !response.body) {
      await response.body?.cancel();
      return false;
    }
    const reader = response.body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
    try {
      let text = "", bytesRead = 0;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytesRead += chunk.value.byteLength;
        if (bytesRead > 1024) return false;
        text += decoder.decode(chunk.value, { stream: true });
      }
      signal.throwIfAborted();
      const body: unknown = JSON.parse(text + decoder.decode());
      return body !== null && typeof body === "object" && "ok" in body && body.ok === true;
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  } catch { return false; }
}

/** Optional installation preparation or availability check. The selection can
 * be held and reused on reopen. It carries no credential or proof admission. */
export async function setupReceizCrystalNode(
  input: ReceizCrystalNodeSetupInput, options: ReceizCrystalNodeSetupOptions = {},
): Promise<ReceizCrystalNodeSetupResult> {
  if (input.mode === "hosted") {
    const selection = Object.freeze({ mode: "hosted", baseUrl: setupOrigin(input.baseUrl) });
    const reachable = await checkHealth(selection.baseUrl + "/health", options);
    return Object.freeze({ status: reachable ? "reachable" : "unavailable", selection });
  }
  if (input.mode !== "local" || !isAbsolute(input.sourceDirectory)) throw new Error(privateDirectoryRequired);
  const selectedDirectory = resolve(input.sourceDirectory), publicOrigin = setupOrigin(input.publicOrigin);
  let directory: "created" | "existing" = "existing";
  if (input.createSourceDirectory === true) {
    try {
      await mkdir(selectedDirectory, { mode: 0o700 });
      directory = "created";
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw new Error(privateDirectoryRequired, { cause: error });
    }
  }
  const info = await lstat(selectedDirectory).catch((error: unknown) => { throw new Error(privateDirectoryRequired, { cause: error }); });
  if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077) !== 0) throw new Error(privateDirectoryRequired);
  const sourceDirectory = await realpath(selectedDirectory);
  const held = await lstat(sourceDirectory);
  if (held.ino !== info.ino || held.dev !== info.dev || !held.isDirectory() || (held.mode & 0o077) !== 0) throw new Error(privateDirectoryRequired);
  try {
    await checkSourceFilesystem(sourceDirectory);
    if (directory === "created") await syncDirectory(dirname(sourceDirectory));
  } catch (error) { throw new Error("CRYSTAL_SETUP_FILESYSTEM_UNAVAILABLE", { cause: error }); }
  const selection = Object.freeze({ mode: "local", sourceDirectory, publicOrigin });
  return Object.freeze({ status: "prepared", selection, directory });
}
