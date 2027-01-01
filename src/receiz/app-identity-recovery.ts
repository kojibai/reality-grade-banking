import {loadReceiz} from './client';
import {recoverPbiAccountInline} from './pbi-account-inline';
import {readPbiOriginal} from './pbi-identity-recovery';

let pending=false;

/** User-initiated only. Consumer installs on its own origin after its own
 * canonical restore. A passkey, a UID or a vault header alone cannot sign in. */
export async function recoverAppIdentity():Promise<File> {
  // A second consumer must never receive the first caller's private file.
  if(pending)throw Error('PBI_RECOVERY_BUSY');
  pending=true;
  try{return await recoverOriginal();}
  finally{pending=false;}
}

async function recoverOriginal():Promise<File> {
  const {accountUid,credentialId,recoverySecret}=await recoverPbiAccountInline({existingOnly:true,withRecovery:true});
  if(!recoverySecret)throw Error('PBI_RECOVERY_PASSKEY_UNAVAILABLE');
  try{
    const result=await readPbiOriginal({accountUid,credentialId,recoverySecret},async original=>{
      try{
        const sdk=await loadReceiz();
        const verified=await sdk.verifyReceizArtifact(original.bytes);
        const admission=await sdk.createReceizArtifactAdmissionEngine()(verified,
          {profile:'identity',identityPassphrase:original.phrase});
        const binding=await sdk.readReceizIdentityPublicBinding(admission);
        if(!binding.signatureVerified||!binding.identityOwnerReceizId)throw Error('PBI_RECOVERY_INVALID');
        // File snapshots its bytes. No secret or temporary admission crosses
        // into the host's separate importer runtime.
        const file=new File([new Uint8Array(original.bytes)],original.filename,
          {type:original.filename.toLowerCase().endsWith('.png')?'image/png':'application/octet-stream'});
        return {binding:{keyId:binding.keyId,identityOwnerReceizId:binding.identityOwnerReceizId},file,dispose(){}};
      }finally{original.bytes.fill(0);}
    });
    if(!result)throw Error('PBI_RECOVERY_UNAVAILABLE');
    return result.file;
  }finally{recoverySecret.fill(0);}
}
