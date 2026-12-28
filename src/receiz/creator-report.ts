// Receiz is the sole issuer of referral codes, payment attribution and payout
// status. This display projection never admits a payment or starts checkout.
export const creatorCode=(value:unknown):value is string=>
 typeof value==='string'&&/^[A-Z0-9]{4,24}$/.test(value);
export type CreatorActivity={
 plan:'premium'|'business'|'pro';
 commissionCents:number|null;
 status:'pending'|'approved'|'paid'|'reversed';
};
export type CreatorReport={
 code:string;
 status:'active'|'paused'|'pending';
 activity:CreatorActivity[]|null;
 clicks:number|null;
 paidSignups:number|null;
};
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
const record=(input:unknown):Record<string,unknown>=>
 input!==null&&typeof input==='object'&&!Array.isArray(input)?input as Record<string,unknown>:{};

// The Receiz summary also serves demonstration data to new accounts. A
// simulated row, goal or projected month never enters the member report.
export function creatorReport(raw:unknown,confirmedCode?:unknown):CreatorReport {
 const summary=record(raw),profile=record(summary.profile),snapshot=record(summary.snapshot);
 const code=profile.referralCode,status=profile.status;
 if(!creatorCode(code)||!['active','paused','pending'].includes(String(status))||typeof status!=='string')
  throw Error('CREATOR_PROFILE_UNAVAILABLE');
 const base={code,status:status as CreatorReport['status']};
 if(summary.mode==='simulated'&&confirmedCode===code)
  return {...base,activity:null,clicks:null,paidSignups:null};
 if(summary.mode!=='live'||!count(snapshot.clicks30d)||!count(snapshot.paid30d)||!Array.isArray(summary.recentConversions))
  throw Error('CREATOR_REPORT_UNAVAILABLE');
 return {...base,activity:activityRows(summary.recentConversions),clicks:snapshot.clicks30d,paidSignups:snapshot.paid30d};
}

// Keep the same bounded, display-only fields on the wire and on cold reopen.
export function readCreatorDisplay(raw:unknown):CreatorReport{
 const {code,status,activity,clicks,paidSignups}=record(raw);
 if(!creatorCode(code)||(status!=='active'&&status!=='pending'&&status!=='paused'))throw Error('CREATOR_PROFILE_UNAVAILABLE');
 if(activity===null&&clicks===null&&paidSignups===null)return {code,status,activity,clicks,paidSignups};
 if(!Array.isArray(activity)||!count(clicks)||!count(paidSignups))throw Error('CREATOR_REPORT_UNAVAILABLE');
 return {code,status,activity:activityRows(activity),clicks,paidSignups};
}

function activityRows(rows:unknown[]){
 return rows.slice(0,10).map(item=>{
  const {plan,status,commissionCents}=record(item);
  if(typeof plan!=='string'||!['premium','business','pro'].includes(plan)||
     typeof status!=='string'||!['pending','approved','paid','reversed'].includes(status)||
     (commissionCents!==null&&!count(commissionCents)))throw Error('CREATOR_ACTIVITY_INVALID');
  return {plan,status,commissionCents} as CreatorActivity;
 });
}
