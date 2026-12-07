import {bookingOverrides,publicBookingCalendarPath} from './booking-link';
import type {OrganizerRequest} from './native-organizer';
import {createPublicBookingRequest} from './public-booking-request';

interface BookingEntryPage {
 location:Pick<Location,'pathname'|'search'>;
 __bankeizBookingOpening?:{path:string;response:Promise<Response>};
}

export function readPublicBookingEntry(location:BookingEntryPage['location']){
 const match=/^\/book\/([a-z0-9_]{3,24})\/?$/.exec(location.pathname);
 return match?{username:match[1],query:new URLSearchParams(location.search)}:null;
}

export function beginPublicBookingOpening(page:BookingEntryPage,request:typeof fetch=globalThis.fetch){
 const entry=readPublicBookingEntry(page.location);
 if(!entry||entry.query.has('checkoutReturn')||page.__bankeizBookingOpening)return;
 try{
  const path=publicBookingCalendarPath(entry.username,bookingOverrides(entry.query));
  const response=createPublicBookingRequest(request)(path);
  page.__bankeizBookingOpening={path,response};
  // Hydration may attach after a network failure. Keep that rejection on the
  // original promise for the booking service to handle.
  void response.catch(()=>{});
 }catch{
  // Invalid options are handled by the normal entry.
 }
}

export function publicBookingEntryRequest(page:BookingEntryPage,request:typeof fetch=globalThis.fetch):OrganizerRequest{
 const fetchBooking=createPublicBookingRequest(request);
 let opening=page.__bankeizBookingOpening;
 delete page.__bankeizBookingOpening;
 return (path,init)=>{
  if(opening?.path===path&&(init?.method??'GET')==='GET'&&!init?.signal){
   const {response}=opening;
   opening=undefined;
   return response;
  }
  return fetchBooking(path,init);
 };
}
