export const fulfillmentStatuses=['pending','preparing','ready','fulfilled'] as const;
export type FulfillmentStatus=(typeof fulfillmentStatuses)[number];
export type FulfillmentUpdate={status:Exclude<FulfillmentStatus,'pending'>;note:string};
export interface CounterFulfillment{
 revision:number;
 status:FulfillmentStatus;
 note:string;
 updatedAt:string|null;
}

export function parseCounterFulfillment(value:unknown):CounterFulfillment|null{
 if(value===null)return null;
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Order fulfillment is unavailable.');
 const {revision,status,note,updatedAt}=value as Partial<CounterFulfillment>;
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||!status||!fulfillmentStatuses.includes(status)||
  typeof note!=='string'||[...note].length>400||updatedAt!==null&&(typeof updatedAt!=='string'||!Number.isFinite(Date.parse(updatedAt)))){
  throw Error('Order fulfillment is unavailable.');
 }
 return {revision,status,note,updatedAt};
}
