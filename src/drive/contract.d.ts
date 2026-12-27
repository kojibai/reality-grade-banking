import type { Opened, Seal } from "./model";
type RecordResult = Promise<{ opened: Opened; reference: string }>;
export function admit(file: File, expected?: string): RecordResult;
export function prepare(
  file: File,
  owner: string,
  seal: Seal,
  proofOnly?: boolean,
  nativePng?: boolean,
): RecordResult;
export function held(ref: string, sha: string): Promise<Opened | null>;
export function pack(image: Uint8Array, archive: Uint8Array): Uint8Array<ArrayBuffer>;
export function unpack(image: Uint8Array): Uint8Array<ArrayBuffer>;

export function archiveContents(image: Uint8Array): Promise<Map<string, Uint8Array>>;

export function sealDocument(file:File,host:import("./model").Host,id:string,previous?:Opened): Promise<File>;

export function previewArchive(blob: Blob): Promise<{paths:string[]; thumbnail?: Uint8Array}>;
