import type {AccountPresentation} from './account-presentation';
import type {BookingOffer} from './booking-offers';
import {mergeCalendarSourceEvents,projectCalendarPortableOriginals,type CalendarSourceProof} from './calendar-source-projection';
export interface OrganizerContact {
 attendeePresentation?:Readonly<{identitySource:'account-email-association';userId:string;email:string;displayName:string|null;username:string|null}>;
 id:string;linkedUserId:string;fullName:string;email:string;phone:string;
 company?:string;role?:string;location?:string;notes?:string;tags?:string[];
 emails?:string[];phones?:string[];createdAt:string;updatedAt:string;
 interactions:Array<{id:string;kind:string;summary:string;detail:string;occurredAt:string;conversationId?:string}>;
 [key:string]:unknown;
}
export interface OrganizerEvent {
 sourceProof?:CalendarSourceProof;
 id:string;ownerUserId:string;createdByUserId?:string|null;title:string;kind:string;source:string;
 startAt:string;endAt:string;location:string;note:string;attendees:string[];metadata:Record<string,unknown>;
 createdAt:string;updatedAt:string;
}
export interface CalendarRange {start:string;end:string}
export interface BookingSchedule {timezone?:string;timezoneMode?:'auto'|'manual';slotMinutes:number;hourStarts:number[];weekdayIndexes:number[];daysForward:number;allowSameDay?:boolean;minimumNoticeMinutes?:number}
export interface BookingQuestion {id:string;label:string;required:boolean}
export interface BookingSlot {id:string;startAt:string;endAt:string}
export interface PublicBookingConversation {state:'ready'|'unavailable'|'unknown';ownerUserId:string;username:string}
export interface BookingPrice {currency:'usd';priceUsdCents:string;feeUsdCents:'0';policyRevision:string|null}
export interface BookingSettings {conversationEnabled:boolean;conversationAvailable?:boolean}
export interface BookingSettingsInput {bookingPriceUsdCents?:string;bookingPolicyRevision?:string|null;conversationEnabled?:boolean;bookingOffers?:BookingOffer[]}
export interface BookingAvailability {
 bookingPrice?:BookingPrice;bookingSettings?:BookingSettings;bookingOffers?:BookingOffer[];selectedBookingOffer?:BookingOffer;
 conversation?:PublicBookingConversation;
 owner:AccountPresentation&{userId?:string;username:string;displayName:string;avatarUrl:string|null};scheduleConfig:BookingSchedule;savedScheduleConfig:BookingSchedule;
 customQuestions:BookingQuestion[];savedCustomQuestions:BookingQuestion[];slots:BookingSlot[];
}
export interface OrganizerDisplay {
 schema:'bankeiz.organizer-display.v1';accountUid:string;contacts:OrganizerContact[]|null;contactsComplete?:boolean;
 events:OrganizerEvent[]|null;
 ranges:Array<CalendarRange&{complete:boolean}>;
 username:string|null;
}
export interface AppointmentInput {
 meetingPriceUsdCents?:string;
 inviteEmails?:string[];meetingAttendance?:{eventId:string;key:string};meeting?:boolean;meetingRequestId?:string;
 title:string;startAt:string;endAt:string;location?:string;note?:string;attendees?:string[];
 metadata?:Record<string,unknown>;kind?:'appointment';source?:'manual'|'message';
}
export const organizerRecord=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const text=(v:unknown)=>typeof v==='string';
const date=(v:unknown):v is string=>text(v)&&v.length<=40&&Number.isFinite(Date.parse(v));
export function organizerContact(value:unknown):OrganizerContact {
 const v=organizerRecord(value);
 if(!text(v.id)||!v.id||v.id.length>200||!text(v.fullName)||v.fullName.length>300||!text(v.email)||!text(v.phone)||!text(v.linkedUserId)||!date(v.createdAt)||!date(v.updatedAt)||!Array.isArray(v.interactions)||v.interactions.length>20000)throw Error('ORGANIZER_CONTACT_INVALID');
 const fields=['id','linkedUserId','identityKind','identitySource','visitorKey','threadKey','entityType','fullName','company','role','email','phone','emails','phones','interestTags','profileSummary','location','tags','notes','nextStep','stage','source','inviteStatus','lastMeetingOn','lastInteractionAt','ownerMessages','twinMessages','createdAt','updatedAt','interactions'];
 const attendee=organizerRecord(v.attendeePresentation),email=typeof attendee.email==='string'?attendee.email.trim().toLowerCase():'';
 const presentation=attendee.identitySource==='account-email-association'&&attendee.userId===v.linkedUserId&&v.linkedUserId&&[v.email,...(Array.isArray(v.emails)?v.emails:[])].some(value=>typeof value==='string'&&value.trim().toLowerCase()===email)&&
  (attendee.displayName===null||typeof attendee.displayName==='string'&&attendee.displayName.length<=160)&&(attendee.username===null||typeof attendee.username==='string'&&/^[a-z0-9_]{3,24}$/.test(attendee.username))
  ?{identitySource:'account-email-association',userId:attendee.userId,email,displayName:attendee.displayName,username:attendee.username}:null;
 return {...Object.fromEntries(fields.filter(key=>key in v).map(key=>[key,v[key]])),...(presentation?{attendeePresentation:presentation}:{})} as unknown as OrganizerContact;
}
export function organizerEvent(value:unknown,owner?:string):OrganizerEvent {
 const v=organizerRecord(value),invitation=organizerRecord(organizerRecord(v.metadata).bankMeetingInvitation);
 if(!text(v.id)||!v.id||!text(v.ownerUserId)||owner&&v.ownerUserId!==owner&&!(invitation.schema==='bankeiz.meeting.invitation.v1'&&invitation.recipientUserId===owner&&invitation.hostUserId===v.ownerUserId)||!text(v.title)||v.title.length>2000||!date(v.startAt)||!date(v.endAt)||Date.parse(v.endAt)<=Date.parse(v.startAt)||!text(v.location)||!text(v.note)||!Array.isArray(v.attendees)||!v.attendees.every(text)||!text(v.kind)||!text(v.source)||!date(v.createdAt)||!date(v.updatedAt))throw Error('ORGANIZER_EVENT_INVALID');
 return {...v,metadata:organizerRecord(v.metadata)} as unknown as OrganizerEvent;
}
export function calendarRange(value:CalendarRange):CalendarRange {
 if(!date(value.start)||!date(value.end)||Date.parse(value.end)<=Date.parse(value.start)||Date.parse(value.end)-Date.parse(value.start)>366*86400000)throw Error('ORGANIZER_RANGE_INVALID');
 return {start:new Date(value.start).toISOString(),end:new Date(value.end).toISOString()};
}
export function readOrganizerDisplay(value:unknown,owner:string):OrganizerDisplay|null {
 try{const v=organizerRecord(value);if(v.schema!=='bankeiz.organizer-display.v1'||v.accountUid!==owner||!Array.isArray(v.ranges)||v.ranges.length>20000||v.contacts!==null&&!Array.isArray(v.contacts))return null;
  const events=v.events===null||v.events===undefined?null:Array.isArray(v.events)&&v.events.length<=20000?v.events.map(value=>organizerEvent(value,owner)):null;
  return{schema:'bankeiz.organizer-display.v1',accountUid:owner,contactsComplete:v.contactsComplete!==false&&v.contacts!==null,contacts:v.contacts===null?null:(v.contacts as unknown[]).map(organizerContact),events,ranges:v.ranges.map(value=>{const row=organizerRecord(value),range=calendarRange(row as unknown as CalendarRange);return{...range,complete:row.complete===true};}),username:typeof v.username==='string'&&/^[a-z0-9_]{3,24}$/.test(v.username)?v.username:null};
 }catch{return null;}
}

export const orderOrganizerEvents=(events:OrganizerEvent[])=>mergeCalendarSourceEvents([],events).sort((a,b)=>a.startAt.localeCompare(b.startAt)||a.id.localeCompare(b.id));

/** The same admitted local/carried projection feeds first paint and the
 * existing organizer. It grants no transport or write authority. */
export function projectOrganizerDisplay(accountUid:string,retained?:unknown,carried?:unknown):OrganizerDisplay {
 let display=readOrganizerDisplay(retained,accountUid)??{schema:'bankeiz.organizer-display.v1' as const,accountUid,contacts:null,contactsComplete:false,events:null,ranges:[],username:null};
 if(display.events!==null)display={...display,events:orderOrganizerEvents(display.events)};
 // The caller supplies only the SDK-admitted, already-verified portable state.
 // Use its existing domain shapes without repeating identity/proof admission.
 if(carried){const state=organizerRecord(carried),contacts=organizerRecord(state.contactsProjection).contacts??state.contacts,calendar=organizerRecord(state.calendar),events=calendar.events??state.calendarEvents;
  if(display.contacts===null&&Array.isArray(contacts))try{display={...display,contacts:contacts.map(organizerContact),contactsComplete:true};}catch{/* Partial carried domains never erase a stronger held view. */}
  if(display.events===null&&Array.isArray(events))try{display={...display,events:orderOrganizerEvents(events.map(v=>organizerEvent(v,accountUid)))};}catch{/* Available admitted domains remain independent. */}
  const originals=projectCalendarPortableOriginals(accountUid,state);if(originals.length)display={...display,events:orderOrganizerEvents([...(display.events??[]),...originals])};
 }
 return display;
}

/** Both accepted records stay in held history. The host appointment supplies
 * one visible meeting when an earlier guest attendance copy is also present. */
export function visibleOrganizerEvents(events:OrganizerEvent[]){
 const invitations=new Set(events.flatMap(event=>{const value=organizerRecord(event.metadata.bankMeetingInvitation);return value.schema==='bankeiz.meeting.invitation.v1'&&value.hostUserId===event.ownerUserId&&typeof value.recipientUserId==='string'?[event.id+':'+value.recipientUserId+':'+event.ownerUserId]:[];}));
 return events.filter(event=>{const attendance=organizerRecord(event.metadata.bankMeetingAttendance);return !invitations.has(String(attendance.hostEventId)+':'+event.ownerUserId+':'+String(attendance.hostUserId));});
}
