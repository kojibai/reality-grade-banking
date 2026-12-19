export function hash(bytes:Uint8Array|string):string;
export function sourceInventory():Promise<{path:string;mode:number}[]>;
export function sourceFiles():Promise<{path:string;bytes:Buffer;sha256:string;mode:number}[]>;
export function sourceFileEntries():AsyncGenerator<{path:string;bytes:Buffer;sha256:string;mode:number}>;
