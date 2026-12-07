import type {OrganizerEvent} from './organizer-types';

export const organizerRecord=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const text=(v:unknown)=>typeof v==='string';
export const organizerDate=(v:unknown):v is string=>text(v)&&v.length<=40&&Number.isFinite(Date.parse(v));
export function organizerEvent(value:unknown,owner?:string):OrganizerEvent {
 const v=organizerRecord(value),invitation=organizerRecord(organizerRecord(v.metadata).bankMeetingInvitation);
 if(!text(v.id)||!v.id||!text(v.ownerUserId)||owner&&v.ownerUserId!==owner&&!(invitation.schema==='bankeiz.meeting.invitation.v1'&&invitation.recipientUserId===owner&&invitation.hostUserId===v.ownerUserId)||!text(v.title)||v.title.length>2000||!organizerDate(v.startAt)||!organizerDate(v.endAt)||Date.parse(v.endAt)<=Date.parse(v.startAt)||!text(v.location)||!text(v.note)||!Array.isArray(v.attendees)||!v.attendees.every(text)||!text(v.kind)||!text(v.source)||!organizerDate(v.createdAt)||!organizerDate(v.updatedAt))throw Error('ORGANIZER_EVENT_INVALID');
 return {...v,metadata:organizerRecord(v.metadata)} as unknown as OrganizerEvent;
}
