import type {GovernanceTerms} from './governance-documents';
export const governanceSections={charter:'charters',ratification:'ratifications',proposal:'proposals',ballot:'ballots',mandate:'mandates',challenge:'challenges',candidacy:'candidates',closure:'closures',registration:'registrations'} as const;
const digest=/^[a-f0-9]{64}$/;
export function governancePath(kind:GovernanceTerms['kind'],id:string){
  if(!digest.test(id))throw Error('Invalid governance Original digest.');
  return '/vote/'+governanceSections[kind]+'/'+id+'/';
}
export function governanceLocation(url:URL):string|null{
  const match=/^\/vote\/(charters|proposals|ballots|mandates|challenges|ratifications|candidates|closures|registrations)\/([a-f0-9]{64})\/?$/.exec(url.pathname);
  if(match)return match[2];
  const key=url.searchParams.get('original');
  return /^\/vote\/?$/.test(url.pathname)&&key&&digest.test(key)?key:null;
}

export const spotlightGovernance = Object.freeze({
  assetId: 'c43488ba7629fd6c2343598325dcb0ccd9c0e0919ced9d4c554c8c1e3db43649',
  charter: '6be22d1ac5253f8137725d0e003c5c469df27be7e36dd65bdb07b8b805d03897',
  listing: 'profile:bjklock:imported-801fc61c88d88ff936f96a94d543a2b2d91eba11b780331a6532342e1b56331e',
});

export function currencyGovernancePath(assetId:string){
  return assetId===spotlightGovernance.assetId ? governancePath('charter', spotlightGovernance.charter)
    : '/vote/?currency='+encodeURIComponent(assetId);
}

export function governanceCurrencyLocation(url:URL){
  const id = url.searchParams.get('currency');
  return /^\/vote\/?$/.test(url.pathname) && id && digest.test(id) ? id : null;
}
