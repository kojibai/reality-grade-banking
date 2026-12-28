export {sharedExampleMarkup} from "../src/presentation/navigation-envelope.mjs";
export function decodeNavigationEnvelope(input:unknown):{navigation:any;shared:string};
export function encodeNavigationEnvelope(navigation: unknown,shared?:string,options?:{preferSmaller?:boolean;compactText?:boolean;packReceipts?:boolean}): {format:string;decodedBytes:number;compressedBytes?:number;data:string};
export function navigationScript(navigation: unknown,shared?:string,options?:{preferSmaller?:boolean;compactText?:boolean;packReceipts?:boolean}):string;
export function homeNavigationScript(navigation:unknown,shared?:string):Promise<string>;
