import { supabase } from '../db/supabaseClient.js';

/**
 * Recorded voice for Inner Atlas scripts (owner request 2026-12-30): natural-voice English readings, made locally and
 * kept in a private storage bucket. A reader with access (trial, Plus or administrator) gets a link that works for a
 * few hours, long enough for the longest sleep timer, and then expires.
 */
export const RECORDING_BUCKET = 'bookatlas-inner-atlas';
export const RECORDINGS = {
  'blood-code': 'recordings/blood-code-en.mp3',
  'kids-bedtime': 'recordings/kids-bedtime-en.mp3',
} as const;
export type RecordingId = keyof typeof RECORDINGS;
export const LINK_SECONDS = 4 * 60 * 60;

export const isRecordingId = (id: string): id is RecordingId => Object.prototype.hasOwnProperty.call(RECORDINGS, id);

/** A short-lived link to the recording, or null when storage is not set up or the file is missing. */
export async function recordingLink(id: RecordingId): Promise<string | null> {
  if (!supabase) return null;
  const result = await supabase.storage.from(RECORDING_BUCKET).createSignedUrl(RECORDINGS[id], LINK_SECONDS);
  return result.error || !result.data ? null : result.data.signedUrl;
}
