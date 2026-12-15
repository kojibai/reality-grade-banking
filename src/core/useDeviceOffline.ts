import {useSyncExternalStore} from 'react';

const subscribeConnection=(listener:()=>void)=>{
  window.addEventListener('online',listener);window.addEventListener('offline',listener);
  return()=>{window.removeEventListener('online',listener);window.removeEventListener('offline',listener);};
};
const deviceOffline=()=>navigator.onLine===false;
const idle=()=>()=>{};
const server=()=>false;
export function useDeviceOffline(active=true){
  return useSyncExternalStore(active?subscribeConnection:idle,deviceOffline,server);
}
