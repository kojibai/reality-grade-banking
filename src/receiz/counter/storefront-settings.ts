export const storefrontLayouts=['retail','appointments','food','digital'] as const;

export interface StorefrontSettings{
 layout:(typeof storefrontLayouts)[number];
 headline:string;
 details:string;
 accent:string|null;
 products:boolean;
 bookings:boolean;
 twin:boolean;
}

export interface StorefrontSettingsState{
 revision:number;
 settings:StorefrontSettings;
}

export const defaultStorefrontSettings:StorefrontSettings={
 layout:'retail',headline:'',details:'',accent:null,products:true,bookings:false,twin:false,
};

export function parseStorefrontSettings(value:unknown):StorefrontSettings{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Store settings are unavailable.');
 const {layout,headline,details,accent,products,bookings,twin}=value as Partial<StorefrontSettings>;
 if(!layout||!storefrontLayouts.includes(layout)||typeof headline!=='string'||headline.length>100||
  typeof details!=='string'||details.length>600||accent!==null&&(typeof accent!=='string'||!/^#[0-9a-f]{6}$/.test(accent))||
  typeof products!=='boolean'||typeof bookings!=='boolean'||typeof twin!=='boolean')throw Error('Store settings are unavailable.');
 return {layout,headline,details,accent,products,bookings,twin};
}

export function readStorefrontSettingsState(revision:unknown,settings:unknown):StorefrontSettingsState{
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)throw Error('Store settings are unavailable.');
 return {revision,settings:settings===null&&revision===0?defaultStorefrontSettings:parseStorefrontSettings(settings)};
}
