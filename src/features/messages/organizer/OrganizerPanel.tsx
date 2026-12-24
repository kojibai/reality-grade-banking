import {contactConversationIds,contactEmails,savedConversationContact} from '../../../receiz/contact-conversation';
import {accountCreationPresentation} from '../../../receiz/account-presentation';
import {OrganizerShortcuts} from './OrganizerShortcuts';
import {InlineOpening} from '../../../components/InlineOpening';
import {parseOrganizerContactsFile} from '../../../receiz/contact-import';
import {deviceCalendarTimezone} from '../../../receiz/calendar-timezone';
import {Upload} from 'lucide-react';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {OpenIdentity} from '../../../receiz/native-identity';
import type {ChatPerson} from '../../../receiz/native-messaging';
import type {AppointmentInput,BookingAvailability,BookingQuestion,BookingSchedule,BookingSettingsInput,NativeOrganizer,OrganizerContact,OrganizerEvent} from '../../../receiz/native-organizer';
import {ContactForm,ContactsView,PersonView} from './ContactViews';
import {AppointmentForm,CalendarView,EventView,calendarWindow,type CalendarLayout} from './CalendarViews';
import {AvailabilityForm,BookingLinks} from './BookingSettings';
import {Back,OrganizerFailure,localDay} from './ui';
import './organizer.css';
type View='contacts'|'person'|'contact-form'|'import'|'calendar'|'event'|'appointment'|'links'|'availability'|'custom';
export interface OrganizerEntry {id:number;view:'contacts'|'calendar'|'person'|'appointment';person?:ChatPerson;conversationId?:string;correspondent?:{email:string;displayName:string};appointment?:AppointmentInput}
export function OrganizerPanel({identity,entry,active,onBack,onMessage,onEmailMessage,onOpenConversation,returnLabel='Return to conversation'}:{identity:OpenIdentity;entry:OrganizerEntry;active:boolean;onBack():void;returnLabel?:string;onMessage?(person:ChatPerson):void;onEmailMessage?(recipient:{address:string;name:string}):void;onOpenConversation?(contact:OrganizerContact,origin?:string):boolean}){
 const initialAppointment=useRef(entry.appointment);
 const [day,setDay]=useState(()=>localDay(new Date()));
 const [held]=useState(()=>identity.knownOrganizerDisplay?.()??null);
 const [api,setApi]=useState<NativeOrganizer|null>(()=>identity.knownOrganizer?.()??null),[selectedView,setView]=useState<View>(entry.view),[contacts,setContacts]=useState<OrganizerContact[]|null>(()=>api?.knownContacts()??held?.contacts??null),[events,setEvents]=useState<OrganizerEvent[]|null>(()=>api?.knownEvents(calendarWindow(day))??(held?.events??null)),[person,setPerson]=useState<OrganizerContact|null>(null),[event,setEvent]=useState<OrganizerEvent|null>(null),[editContact,setEditContact]=useState<OrganizerContact|null>(null),[editEvent,setEditEvent]=useState<OrganizerEvent|null>(null),[availability,setAvailability]=useState<BookingAvailability|null>(()=>{const username=identity.accountUsername?.()??identity.username??api?.known().username;return username?api?.knownAvailability(username)??null:null;}),[error,setError]=useState<unknown>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[contactSearch,setContactSearch]=useState(''),[calendarLayout,setCalendarLayout]=useState<CalendarLayout>('agenda');
 const manualPersonEntry=useRef<number|null>(null);
 const [checkedContactEntry,setCheckedContactEntry]=useState<number|null>(null);
 const entryContactKey={id:entry.conversationId,peer:entry.person?.userId,email:entry.correspondent?.email.trim().toLowerCase()};
 const instantMeeting=useRef<AppointmentInput|null>(null),navigation=useRef(0),selectedEvent=useRef(event);selectedEvent.current=event;
 const apiRef=useRef(api);apiRef.current=api;
 const calendarEntry=useRef<{api:NativeOrganizer;id:number}|null>(null),contactsEntry=useRef<{api:NativeOrganizer;id:number}|null>(null);
 const alive=useRef(true),scroll=useRef<HTMLDivElement>(null),scrolls=useRef(new Map<string,number>()),viewRef=useRef<View>(entry.view),entryRef=useRef(entry.id),writeInFlight=useRef(false);
 // The retained panel can reopen on a different view. Paint and refresh
 // that destination immediately, before go() commits its navigation state.
 const entering=entryRef.current!==entry.id;
 const view=entering?entry.view:selectedView;
 const username=identity.accountUsername?.()??identity.username??api?.known().username??null;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[identity]);
 useEffect(()=>{if(!active){calendarEntry.current=null;contactsEntry.current=null;}},[active]);
 useEffect(()=>{if(!active)return;let current=true;const known=apiRef.current??identity.knownOrganizer?.();if(!known&&!identity.organizer){setError('Contacts and Calendar are not available for this ID yet.');return;}void (known?Promise.resolve(known):identity.organizer!()).then(value=>{if(current&&alive.current){setApi(value);setContacts(value.knownContacts());setEvents(value.knownEvents(calendarWindow(day)));}}).catch(cause=>{if(current&&alive.current)setError(cause);});return()=>{current=false;};},[identity,active]);
 const go=useCallback((next:View)=>{navigation.current++;if(scroll.current)scrolls.current.set(viewRef.current,scroll.current.scrollTop);viewRef.current=next;setView(next);setError('');setNotice('');},[]);
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scrolls.current.get(view)??0;},[view]);
 useEffect(()=>{if(entry.id===entryRef.current)return;entryRef.current=entry.id;initialAppointment.current=entry.appointment;go(entry.view);},[entry.id,entry.view,go]);
 useEffect(()=>{
  if(manualPersonEntry.current===entry.id)return;
  const p=entry.person,email=entry.correspondent?.email??'';
  if(!p&&!email&&!entry.conversationId){setPerson(null);return;}
  const known=savedConversationContact(contacts??[],entryContactKey);
  if(entry.view==='person'&&entry.conversationId&&!known&&checkedContactEntry!==entry.id){setPerson(null);return;}
  const now=new Date().toISOString(),presentation=p?{username:p.username,avatarUrl:p.avatarUrl,accountPresentation:{...accountCreationPresentation(p as unknown as Record<string,unknown>),userId:p.userId,username:p.username,displayName:p.displayName}}:{};
  if(known)setPerson({...known,...presentation});
  else setPerson({id:p?'conversation:'+p.userId:'conversation:email:'+email,linkedUserId:p?.userId??'',fullName:p?.displayName||entry.correspondent?.displayName||p?.username||email||'Receiz account',email,phone:'',createdAt:now,updatedAt:now,interactions:[],...presentation});
 },[contacts,entry.id,entry.person,entry.correspondent,entry.conversationId,checkedContactEntry]);
 useEffect(()=>{if(!api||!active||!['contacts','person','contact-form'].includes(view))return;let current=true;const known=api.knownContacts();const resolveThread=view==='person'&&entry.conversationId&&manualPersonEntry.current!==entry.id&&checkedContactEntry!==entry.id;
  const refresh=view==='contacts'&&(contactsEntry.current?.api!==api||contactsEntry.current.id!==entry.id)||!!resolveThread&&!savedConversationContact(known??[],entryContactKey);
  if(view==='contacts')contactsEntry.current={api,id:entry.id};setContacts(known);
  void api.contacts(refresh).then(rows=>{if(current&&alive.current){setContacts(rows);if(resolveThread)setCheckedContactEntry(entry.id);}}).catch(cause=>{if(current&&alive.current)setError(cause);});return()=>{current=false;};},[api,active,view,entry.id]);
 const window=useMemo(()=>calendarWindow(day),[day.slice(0,7)]);
 // Held range coverage paints immediately; each explicit entry still needs its
 // existing current read. Date navigation reuses that entry's loaded ranges.
 useEffect(()=>{if(!api||!active||view!=='calendar')return;let current=true;const refresh=calendarEntry.current?.api!==api||calendarEntry.current.id!==entry.id;calendarEntry.current={api,id:entry.id};setEvents(api.knownEvents(window));void api.events(window,refresh).then(rows=>{if(current&&alive.current)setEvents(rows);}).catch(cause=>{if(current&&alive.current)setError(cause);});return()=>{current=false;};},[api,active,view,window,entry.id]);
 useEffect(()=>{if(!api||!active||!username||!['links','availability','custom'].includes(view))return;if(availability&&(availability.savedScheduleConfig.timezoneMode==='manual'||availability.savedScheduleConfig.timezone===deviceCalendarTimezone()))return;let current=true;void api.availability(username).then(value=>{if(current&&alive.current)setAvailability(value);}).catch(cause=>{if(current&&alive.current)setError(cause);});return()=>{current=false;};},[api,active,username,view,availability]);
 useEffect(()=>{if(!api||!active)return;return api.subscribe?.(()=>{setContacts(api.knownContacts());setEvents(api.knownEvents(window));});},[api,active,window]);
 const sync=()=>{if(!api)return;setContacts(api.knownContacts());setEvents(api.knownEvents(window));};
 const run=async(action:()=>Promise<void>)=>{if(!api||writeInFlight.current)return;writeInFlight.current=true;setBusy(true);setError('');try{await action();if(alive.current)sync();}catch(cause){if(alive.current)setError(cause);}finally{writeInFlight.current=false;if(alive.current)setBusy(false);}};
 const message=(target:OrganizerContact)=>{
  const origin=manualPersonEntry.current!==entry.id&&viewRef.current==='person'?entry.conversationId:undefined;
  if(onOpenConversation?.(target,origin))return;
  if(target.linkedUserId){onMessage?.({kind:'user',userId:target.linkedUserId,username:typeof target.username==='string'?target.username:null,displayName:target.fullName,avatarUrl:typeof target.avatarUrl==='string'?target.avatarUrl:null});return;}
  const address=contactEmails(target)[0];
  if(address)onEmailMessage?.({address,name:target.fullName||address});
 };
 const schedule=()=>{setEditEvent(null);go('appointment');};
 const meetNow=()=>void run(async()=>{
  instantMeeting.current??={title:'Live meeting',startAt:new Date().toISOString(),endAt:new Date(Date.now()+3600000).toISOString(),meeting:true,meetingRequestId:crypto.randomUUID(),attendees:[],metadata:{inviteTimezone:deviceCalendarTimezone()}};
  const intent=instantMeeting.current,origin=entryRef.current,saved=await api!.saveEvent(intent);instantMeeting.current=null;if(!alive.current)return;if(viewRef.current==='calendar'&&entryRef.current===origin){setEvent(saved);setDay(localDay(new Date(saved.startAt)));go('event');}
 });
 const invitePeople=(emails:string[])=>void run(async()=>{if(!event)return;const selected=event,generation=navigation.current,origin=entryRef.current,attendees=[...new Set([...event.attendees,...emails])];const saved=await api!.saveEvent({title:event.title,startAt:event.startAt,endAt:event.endAt,location:event.location,note:event.note,attendees,inviteEmails:emails},event.id,event);if(!alive.current)return;if(viewRef.current==='event'&&selectedEvent.current?.id===selected.id&&navigation.current===generation&&entryRef.current===origin){setEvent(saved);const result=api!.invitationResult(saved.id);setNotice(result?.status==='sent'?'Invitations sent.':'Appointment updated. Invitation delivery is pending.');}});
 const saveContact=(input:Record<string,unknown>)=>void run(async()=>{const saved=await api!.saveContact(input,editContact?.id.startsWith('conversation:')?undefined:editContact?.id);if(!alive.current)return;manualPersonEntry.current=entry.id;setPerson(saved);go('person');});
 const saveAppointment=(input:AppointmentInput)=>void run(async()=>{const prepared=editEvent?input:{...input,metadata:{...initialAppointment.current?.metadata,...input.metadata,...(entry.view==='appointment'&&entry.conversationId&&input.meeting?{conversationId:entry.conversationId}:{})}};const saved=await api!.saveEvent(prepared,editEvent?.id,editEvent??undefined);if(!alive.current)return;initialAppointment.current=undefined;setEvent(saved);setDay(localDay(new Date(saved.startAt)));go('event');});
 const settings=(scheduleConfig:BookingSchedule,customQuestions:BookingQuestion[],options?:BookingSettingsInput)=>void run(async()=>{const saved=await api!.saveAvailability(username!,scheduleConfig,customQuestions,options);if(!alive.current)return;setAvailability(previous=>previous?{...previous,...(saved.bookingOffers!==undefined?{bookingOffers:saved.bookingOffers}:{}),...(saved.bookingPrice?{bookingPrice:saved.bookingPrice}:{}),...(saved.bookingSettings?{bookingSettings:{...previous.bookingSettings,...saved.bookingSettings}}:{}),savedScheduleConfig:saved.scheduleConfig as BookingSchedule,scheduleConfig:saved.scheduleConfig as BookingSchedule,savedCustomQuestions:saved.customQuestions as BookingQuestion[],customQuestions:saved.customQuestions as BookingQuestion[]}:null);go('links');setNotice('Availability saved.');});
 const phoneContacts=(navigator as Navigator&{contacts?:{select(properties:string[],options:{multiple:boolean}):Promise<Array<{name?:string[];email?:string[];tel?:string[]}>>}}).contacts;
 const importPhone=()=>void run(async()=>{if(!phoneContacts)throw Error('CONTACT_PICKER_UNAVAILABLE');const chosen=await phoneContacts.select(['name','email','tel'],{multiple:true});if(!chosen.length)return;await api!.importContacts(chosen.map(row=>({fullName:row.name?.[0]??'',email:row.email?.[0]??'',phone:row.tel?.[0]??'',emails:row.email??[],phones:row.tel??[]})),'phone','Device contacts');if(alive.current){go('contacts');setNotice('Contacts imported.');}});
 const linkedPerson=event?contacts?.find(row=>row.email&&event.attendees.includes(row.email))??null:null;
 return <div className="bank-organizer" hidden={!active}><div className="organizer-scroll" ref={scroll}>
  <div className="organizer-topline"><button type="button" className="organizer-return" onClick={onBack}>{returnLabel}</button>{view==='calendar'&&<OrganizerShortcuts ready={!!api} busy={busy} onMeet={meetNow} onBooking={()=>go('links')}/>}</div>
  {view==='contacts'&&<ContactsView waiting={!error} search={contactSearch} onSearch={setContactSearch} contacts={contacts} onOpen={value=>{manualPersonEntry.current=entry.id;setPerson(value);go('person');}} onAdd={()=>{setEditContact(null);go('contact-form');}} onImport={()=>go('import')}/>}
  {view==='person'&&!person&&!error&&<InlineOpening label="Finding the saved contact"/>}
  {view==='person'&&person&&<PersonView person={person} events={events??[]} onBack={()=>go('contacts')} onEdit={()=>{setEditContact(person);go('contact-form');}} onMessage={(contactConversationIds(person).length&&onOpenConversation||entry.conversationId&&manualPersonEntry.current!==entry.id&&onOpenConversation||person.linkedUserId&&onMessage||contactEmails(person).length&&onEmailMessage)?()=>message(person):undefined} onSchedule={schedule}/>}
  {view==='contact-form'&&<ContactForm key={editContact?.id??'new'} person={editContact} busy={busy} onBack={()=>go(editContact?'person':'contacts')} onSave={saveContact} onArchive={editContact&&!editContact.id.startsWith('conversation:')?()=>void run(async()=>{await api!.archiveContact(editContact.id);if(alive.current)go('contacts');}):undefined}/>}
  {view==='import'&&<><Back onClick={()=>go('contacts')}>Contacts</Back><h3 className="organizer-lead">Bring your people.</h3><p className="organizer-sub">Import your saved contacts into this same Receiz ID.</p><label className="organizer-import"><Upload size={22} aria-hidden="true"/><span><strong>Choose a contacts file</strong><small>CSV, vCard or JSON</small></span><input aria-label="Choose a contacts file" type="file" accept=".json,.csv,.vcf,.vcard,application/json,text/csv,text/vcard" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(!file)return;void run(async()=>{if(file.size>5*1024*1024)throw Error('CONTACT_IMPORT_CAPACITY');const parsed=parseOrganizerContactsFile(file.name,await file.text());await api!.importContacts(parsed.contacts,parsed.source,file.name);if(alive.current){go('contacts');setNotice('Contacts imported.');}});}}/></label><p className="organizer-sub">CSV, vCard or JSON · your existing contacts, together.</p>{phoneContacts&&<button type="button" className="organizer-primary" disabled={busy} onClick={importPhone}>Choose from device contacts</button>}</>}
  {view==='calendar'&&<CalendarView waiting={!error} layout={calendarLayout} onLayout={setCalendarLayout} events={events} day={day} onDay={setDay} onOpen={value=>{setEvent(value);go('event');}} onAdd={()=>{setPerson(null);schedule();}} onLinks={()=>go('links')}/>}
  {view==='appointment'&&<AppointmentForm key={editEvent?.id??'new:'+person?.id+':'+entry.id} person={person} event={editEvent} initial={editEvent?undefined:entering?entry.appointment:initialAppointment.current} day={day} busy={busy} onBack={()=>go(editEvent?'event':person?'person':'calendar')} onSave={saveAppointment}/>}
  {view==='event'&&event&&<EventView identity={identity} api={api??undefined} event={event} onInvite={invitePeople} person={linkedPerson} busy={busy} onBack={()=>go('calendar')} onEdit={()=>{setEditEvent(event);setPerson(linkedPerson);go('appointment');}} onCancel={()=>void run(async()=>{const saved=await api!.cancelEvent(event.id,event);if(alive.current)setEvent(saved);})} onMessage={onMessage&&linkedPerson?.linkedUserId?()=>message(linkedPerson):undefined}/>}
  {view==='links'&&<BookingLinks username={username} availability={availability} onBack={()=>go('calendar')} onSettings={()=>go('availability')} onCustom={()=>go('custom')} onError={cause=>setError(cause)}/>}
  {(view==='availability'||view==='custom')&&(availability&&username?<AvailabilityForm key={view} initial={availability} custom={view==='custom'} busy={busy} username={username} onBack={()=>go('links')} onSave={settings} onError={cause=>setError(cause)}/>:<><Back onClick={()=>go('links')}>Your booking link</Back><p className="organizer-sub"><InlineOpening label="Preparing your availability"/></p></>)}
  {notice&&<p className="organizer-sub" role="status">{notice}</p>}{error!==null&&error!==''&&<OrganizerFailure error={error}/>}
 </div></div>;
}
