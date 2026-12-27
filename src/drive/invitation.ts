import {createNativeIdentity, forgetDeviceIdentity, importNativeIdentity} from "../receiz/native-identity";
import {uuid} from "./model";
import {driveRoute} from "./navigation";

// Only the verified email entrance changes the initial restore operation.
// The normal account hook owns the resulting identity and disposes it on exit.
export function driveInvitation(){
  const share=driveRoute();
  if(!share||!uuid.test(share)||!new URLSearchParams(location.search).has("invitation"))return;
  async function restoreNativeIdentity(){
    while(document.visibilityState!=="visible")
      await new Promise<void>(resolve=>document.addEventListener("visibilitychange",()=>resolve(),{once:true}));
    const r=await fetch("/api/bank/native/email-drive/open?share="+share,{
      method:"POST",cache:"no-store",redirect:"error"
    });
    if(!r.ok)throw Error("Use the original invitation to open this shared item.");
    const {uid}=await r.json();
    const identity=await (await import("../receiz/pbi-account")).openVerifiedEmailAccount(uid);
    if(driveRoute()===share)history.replaceState(history.state,"","/drive?share="+share);
    return identity;
  }
  return {createNativeIdentity,forgetDeviceIdentity,importNativeIdentity,restoreNativeIdentity};
}
