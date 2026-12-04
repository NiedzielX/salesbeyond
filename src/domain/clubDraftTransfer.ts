import {clubPresentationIds} from '../data/clubPresentation.ts';
import {eventCatalog} from '../data/event.ts';
import {validateClubWorkspaceDraft, type ClubWorkspaceDraft} from './clubWorkspaceDraft.ts';

export const MAX_DRAFT_FILE_BYTES = 20_000;

const clubs = new Set<string>(clubPresentationIds);
const events = new Set(eventCatalog.map(event => event.id));
const safeId = /^[a-z0-9][a-z0-9-]*$/;
const utf8 = new TextEncoder();

export function encodeClubDraftTransfer(
  draft: ClubWorkspaceDraft,
  clubId: string,
  eventId: string,
): {json: string; filename: string} | null {
  if (!clubs.has(clubId) || !events.has(eventId) || !safeId.test(clubId) || !safeId.test(eventId)) return null;
  const validated = validateClubWorkspaceDraft(draft, clubId, eventId);
  if (!validated) return null;
  const json = `${JSON.stringify(validated, null, 2)}\n`;
  if (utf8.encode(json).byteLength > MAX_DRAFT_FILE_BYTES) return null;
  return {json, filename: `club-draft-${clubId}-${eventId}.json`};
}

export function decodeClubDraftTransfer(raw: string, clubId: string, eventId: string): ClubWorkspaceDraft | null {
  if (typeof raw !== 'string' || utf8.encode(raw).byteLength > MAX_DRAFT_FILE_BYTES
    || !clubs.has(clubId) || !events.has(eventId)) return null;
  try {
    return validateClubWorkspaceDraft(JSON.parse(raw) as unknown, clubId, eventId);
  } catch {
    return null;
  }
}
