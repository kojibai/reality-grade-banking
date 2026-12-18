import {offlineProofVerifierDigest} from './offline-proof-build';
import type {ProofInspection as OfflineProofReport} from './proof-inspection';
import type {ReceizVerifiedPayload} from '@receiz/sdk';

export type NativeProofValuationRuntime=Pick<typeof import('../../native/receiz/packages/receiz-sdk/declarations/artifactVerification'),'verifyReceizArtifact'>
 &Pick<typeof import('../../native/receiz/packages/receiz-sdk/declarations/artifactAdmission'),'createReceizArtifactAdmissionEngine'>
 &Pick<typeof import('../../native/receiz/packages/receiz-sdk/declarations/proofValueV129'),'projectReceizProofValueV129'|'sampleReceizProofValueV129'>
 &Pick<typeof import('../../native/receiz/packages/receiz-sdk/declarations/proofValueReplayV129'),'exportReceizProofValueReplayV129'|'verifyReceizProofValueReplayV129'>;
export type OfflineProofVerifier={materials:Record<string,unknown>;valuation:NativeProofValuationRuntime;pngOriginalMaxBytes:number;originalReadCapacity(prefix:Uint8Array):number;readArtifact(bytes:Uint8Array,filename?:string):Promise<{report:OfflineProofReport;payload:ReceizVerifiedPayload}>;inspectArtifact(bytes:Uint8Array,filename?:string):Promise<OfflineProofReport>;inspectWalletCapsule(bundle:unknown):Promise<Record<string,unknown>>;sha256Hex(bytes:Uint8Array|string):Promise<string>};
declare global{var ReceizOfflineVerifier:OfflineProofVerifier;}
export const offlineProofBase='/proof-verifier/v129/';
let runtime:Promise<OfflineProofVerifier>|undefined;

// Value uploads and Ledger use one lazy verifier without loading one another.
export function loadOfflineProofVerifier() {
  return runtime ??= import(/* @vite-ignore */ new URL(offlineProofBase+'verifier.js?build='+offlineProofVerifierDigest,location.origin).href)
    .then(()=>globalThis.ReceizOfflineVerifier)
    .catch(error=>{runtime=undefined;throw error;});
}
