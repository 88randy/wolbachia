export interface ActivityType {
  readonly id: string;
  readonly label_es: string;
  readonly label_en: string;
  readonly is_other: boolean;
  readonly sort: number;
}
export interface ActivityZone {
  readonly id: string;
  readonly code: string;
  readonly quadrant_code: string;
}
/** The downloaded copy the form works from, so no field waits for the server. */
export interface CommunityOptions {
  readonly catalogVersion: string;
  readonly rulesVersion: string;
  readonly types: readonly ActivityType[];
  readonly zones: readonly ActivityZone[];
}
/** What the courier is typing. Saved on the phone as they type; `eventId` is the idempotency key. */
export interface CommunityDraft {
  readonly eventId: string;
  readonly typeId: string | null;
  readonly zoneId: string | null;
  readonly attendance: number;
  readonly agreements: string;
  readonly otherText: string;
  readonly incidentId: string | null;
}
export interface LocalIncident {
  readonly id: string;
  readonly deviceTime: string;
}
export interface CommunityState {
  readonly options: CommunityOptions | null;
  readonly draft: CommunityDraft;
  readonly incidents: readonly LocalIncident[];
}
