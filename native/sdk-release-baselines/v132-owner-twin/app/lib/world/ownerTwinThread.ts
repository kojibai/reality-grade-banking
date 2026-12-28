const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function isOwnerTwinThreadKey(key:unknown,ownerUserId:string):key is string{
 const base=`api:${ownerUserId}`;return typeof key==='string'&&(key===base||key.startsWith(base+':')&&UUID.test(key.slice(base.length+1)));
}
