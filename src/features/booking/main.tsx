import {StrictMode} from 'react';
import {createRoot,hydrateRoot} from 'react-dom/client';
import {createPublicBooking} from '../../receiz/public-booking';
import {publicBookingEntryRequest,readPublicBookingEntry} from '../../receiz/public-booking-entry';
import {PublicBookingPage} from './PublicBookingPage';
import '../../styles/tokens.css';
const entry=readPublicBookingEntry(location),host=document.getElementById('root')!;
let root:ReturnType<typeof createRoot>;const render=(view:React.ReactNode,booking=false)=>{if(booking&&!root&&host.hasAttribute('data-public-booking-rendered'))root=hydrateRoot(host,view,{identifierPrefix:'public-booking-'});else(root??=createRoot(host,{identifierPrefix:'public-booking-'})).render(view);};
if(!entry)render(<main className="booking-page"><h1>Booking link unavailable.</h1><p>Check the link with your host.</p></main>);
else void (async()=>{try{const {username,query}=entry;let returned;
 if(query.has('checkoutReturn')){const {parsePaidBookingReturn}=await import('../../receiz/paid-booking');returned=parsePaidBookingReturn(location.href,location.origin)??undefined;if(!returned)throw Error('BOOKING_RETURN_INVALID');if(window.parent!==window){document.getElementById('root')!.textContent='Returning to your booking…';window.parent.postMessage({source:'receiz-bank-card-return',type:'checkout-returned',sessionId:returned.sessionId},location.origin);return;}}
 const service=createPublicBooking({username,query,request:publicBookingEntryRequest(window)});render(<StrictMode><PublicBookingPage service={service} returned={returned}/></StrictMode>,true);
 }catch{render(<main className="booking-page"><h1>Booking link unavailable.</h1><p>Check the link with your host.</p></main>);}})();
