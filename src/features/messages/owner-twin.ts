import type {TwinSettings} from '../../receiz/twin-workspace';

// Only the accepted owner settings carry this flag. A seeded persona, username,
// plan, draft image or pending write is not a published Twin.
export function hasSavedPersona(settings:TwinSettings){
 const agent=settings.agent;
 return !!(agent?.ownerUserId===settings.profile.userId&&agent.agentId&&agent.displayName?.trim()&&
  agent.systemPersona?.trim()&&agent.policy?.configuredByOwner===true);
}

export function hasSavedPortrait(settings:TwinSettings){
 return !!(settings.avatar?.ownerUserId===settings.profile.userId&&settings.avatar.avatarId&&settings.avatar.avatarImageUrl);
}

export function callableOwner(settings:TwinSettings|null,owner:string,handle:string|null){
 if(!owner||!handle||settings?.profile.userId!==owner||settings.profile.username!==handle||
    !hasSavedPersona(settings)||!hasSavedPortrait(settings))return null;
 const agent=settings.agent!,policy=agent.policy;
 // Same conversation and presentation settings used by the Receiz handset.
 if(!agent.capabilities?.includes('converse')||policy.allowAutonomousReplies===false||policy.deviceFirst===true||
    policy.embodimentMode==='text'||policy.replyVoiceMode==='muted'||policy.autoplayReplies===false)return null;
 return settings.profile.username;
}
