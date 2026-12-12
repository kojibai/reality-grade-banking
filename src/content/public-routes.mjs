// These namespaces have public subpaths and preserve any previously held profile at the root.
export const profileClaimOnlyNamespaces=Object.freeze(['read']);

// Public document aliases only; proof and account routes retain their existing authority.
export const publicRouteAliases=Object.freeze({
 '/institutions/scorecard/':'/registry/',
 '/in-action/':'/action/',
 '/nft/':'/nfts/',
 '/customers/':'/in-practice/',
 '/switch/':'/start/',
 '/standard/':'/standards/',
 '/reality-grade-banking/':'/learn/reality-grade-banking/',
 '/agents/':'/agent/',
 '/learn/identity-continuity/':'/id/',
 '/learn/protect-your-value/':'/protect/',
 '/learn/vaults/':'/vaults/',
 '/business/for/':'/fit/',
 '/cooperatives/':'/coops/',
 '/cooperate/':'/coops/',
});
export function canonicalPublicPath(path){
 const clean=path.replace(/[?#].*$/,'').replace(/index\.html$/,''),normalized=clean==='/'?'/':clean.endsWith('/')?clean:clean+'/';
 return publicRouteAliases[normalized]??normalized;
}
