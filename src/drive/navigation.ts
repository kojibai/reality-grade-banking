import {pushRouteEntry} from '../core/route-history';
import {uuid} from './model';
import type {MouseEvent} from 'react';

export const shareLink = (id: string) => location.origin + "/drive?share=" + id;

export function driveRoute(){
  if(!['/drive','/drive/','/drive/index.html'].includes(location.pathname))return null;
  return new URLSearchParams(location.search).get('share') || '';
}

export function openDrive(share=''){
  if(share && !uuid.test(share))return;
  const path=share?'/drive?share='+share:'/drive';
  if(location.pathname+location.search===path)return;
  if(!pushRouteEntry({drive:true},path))history.replaceState({drive:true},'',path);
  dispatchEvent(new Event('receiz-bank:surface'));
  scrollTo(0,0);
}

export function followDriveLink(event:MouseEvent<HTMLAnchorElement>){
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const share=new URL(event.currentTarget.href).searchParams.get('share');
  if(!share||!uuid.test(share))return;
  event.preventDefault();
  openDrive(share);
}
