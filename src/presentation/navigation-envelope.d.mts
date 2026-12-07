export function sharedExampleMarkup(values:unknown[]|null):string;
export function navigationArrays(navigation:any,examples:unknown[]|null):Array<Array<string|number>>;
export function decodeNavigationEnvelope(input:unknown,readBytes?:(value:{data:string;compressedBytes:number})=>Uint8Array):{navigation:any;shared:string};
