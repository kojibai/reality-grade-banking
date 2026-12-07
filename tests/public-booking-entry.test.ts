import {expect,it,vi} from 'vitest';
import {createPublicBooking} from '../src/receiz/public-booking';
import {beginPublicBookingOpening,publicBookingEntryRequest,readPublicBookingEntry} from '../src/receiz/public-booking-entry';

const pageFor=(path:string)=>({location:new URL(path,'https://bankeiz.com')});
const schedule={slotMinutes:30,hourStarts:[9],weekdayIndexes:[1],daysForward:30};
const availability=(username='alice')=>Response.json({ok:true,owner:{username,displayName:'Host',avatarUrl:null},scheduleConfig:schedule,savedScheduleConfig:schedule,customQuestions:[],savedCustomQuestions:[],slots:[]});

it('starts the existing calendar request and admits its response once for the exact booking link',async()=>{
 const page=pageFor('/book/alice/?timezone=UTC&slotMinutes=30&utm_source=example');
 let release!: (response:Response)=>void;
 const pending=new Promise<Response>(resolve=>{release=resolve;});
 const fetchBooking=vi.fn<typeof fetch>().mockReturnValueOnce(pending).mockResolvedValueOnce(availability());
 beginPublicBookingOpening(page,fetchBooking);
 expect(fetchBooking).toHaveBeenCalledExactlyOnceWith('/api/bank/booking/alice?slotMinutes=30&timezone=UTC',expect.objectContaining({method:'GET',credentials:'same-origin'}));
 beginPublicBookingOpening(page,fetchBooking);
 const service=createPublicBooking({...readPublicBookingEntry(page.location)!,request:publicBookingEntryRequest(page,fetchBooking)});
 const reading=service.availability();
 expect(service.availability()).toBe(reading);
 expect(service.known()).toBeNull();
 release(availability());
 expect((await reading).owner.username).toBe('alice');
 expect(fetchBooking).toHaveBeenCalledTimes(1);
 await service.availability(true);
 expect(fetchBooking).toHaveBeenCalledTimes(2);
});

it('keeps the opening response scoped to its exact method, owner and booking options',async()=>{
 const page=pageFor('/book/alice/?slotMinutes=30');
 const opening=availability();
 const fetchBooking=vi.fn<typeof fetch>().mockResolvedValueOnce(opening).mockImplementation(async()=>availability());
 beginPublicBookingOpening(page,fetchBooking);
 const request=publicBookingEntryRequest(page,fetchBooking);
 const path='/api/calendar/embed/alice?slotMinutes=30';
 expect(await request(path,{method:'POST',body:'{}'})).not.toBe(opening);
 expect(await request('/api/calendar/embed/bravo?slotMinutes=30')).not.toBe(opening);
 expect(await request('/api/calendar/embed/alice?slotMinutes=45')).not.toBe(opening);
 expect(await request(path)).toBe(opening);
 expect(await request(path)).not.toBe(opening);
 expect(fetchBooking).toHaveBeenCalledTimes(5);
});

it('leaves invalid links and checkout returns on the existing entry path',()=>{
 const fetchBooking=vi.fn<typeof fetch>();
 for(const path of ['/booking/','/book/Alice/','/book/alice/?checkoutReturn=1','/book/alice/?slotMinutes=20&slotMinutes=30','/book/alice/?offer=invalid%20offer']){
  beginPublicBookingOpening(pageFor(path),fetchBooking);
 }
 expect(fetchBooking).not.toHaveBeenCalled();
});

it('keeps an opening failure retryable through the normal booking service',async()=>{
 const page=pageFor('/book/alice/');
 const fetchBooking=vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(availability());
 beginPublicBookingOpening(page,fetchBooking);
 const service=createPublicBooking({...readPublicBookingEntry(page.location)!,request:publicBookingEntryRequest(page,fetchBooking)});
 await expect(service.availability()).rejects.toThrow('offline');
 expect(service.known()).toBeNull();
 expect((await service.availability(true)).owner.username).toBe('alice');
});
