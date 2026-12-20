type Page = {head:string;content?:string;[key:string]:unknown};
type PackedPage = {head:string|(string|number)[];content?:string|(string|number)[];[key:string]:unknown};
export function compactNavigation(input:{pages:Record<string,Page>;bank:Page;[key:string]:unknown}, options?:{installedAppearance?:string}):{pages:Record<string,PackedPage>;bank:PackedPage;styles:string[];[key:string]:unknown};
export function shareNestedStyleParts<T extends {styles:string[];pages:Record<string,PackedPage>;bank:PackedPage}>(input:T):T & {pages:Record<string,T['pages'][keyof T['pages']]>};
