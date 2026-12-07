export const COMPACT_NAVIGATION_ENVELOPE_FORMAT:string;
export function encodeNavigationBytes(bytes:Uint8Array):string;
export function sharedExampleMarkup(values:unknown[]|null):string;
export function navigationArrays(navigation:any,examples:unknown[]|null):Array<Array<string|number>>;
export function decodeNavigationEnvelope(input:unknown):{navigation:any;shared:string};
