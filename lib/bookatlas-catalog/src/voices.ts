/** Curated Gemini studio voices. Gender/style follow Google's published voice catalog. */
export const STUDIO_VOICES = [
  { id: 'Sulafat', name: 'Sulafat', gender: 'Female', style: 'Warm', recommended: true,
    direction: 'Warm, natural and expressive audiobook narration with measured pacing and clear diction.' },
  { id: 'Charon', name: 'Charon', gender: 'Male', style: 'Informative', recommended: true,
    direction: 'Calm, informative and expressive audiobook narration with measured pacing and clear diction.' },
  { id: 'Kore', name: 'Kore', gender: 'Female', style: 'Firm', recommended: false,
    direction: 'Confident, clear audiobook narration with natural phrasing and measured pacing.' },
  { id: 'Puck', name: 'Puck', gender: 'Male', style: 'Upbeat', recommended: false,
    direction: 'Engaging, upbeat audiobook narration with clear diction and controlled, natural pacing.' },
  { id: 'Aoede', name: 'Aoede', gender: 'Female', style: 'Breezy', recommended: false,
    direction: 'Light, relaxed audiobook narration with natural phrasing and clear diction.' },
  { id: 'Fenrir', name: 'Fenrir', gender: 'Male', style: 'Excitable', recommended: false,
    direction: 'Lively, expressive audiobook narration with clear diction and controlled pacing.' },
  { id: 'Zephyr', name: 'Zephyr', gender: 'Female', style: 'Bright', recommended: false,
    direction: 'Bright, articulate audiobook narration with natural phrasing and measured pacing.' },
] as const;

export type StudioVoiceId = typeof STUDIO_VOICES[number]['id'];
export const DEFAULT_FEMALE_VOICE: StudioVoiceId = 'Sulafat';
export const DEFAULT_MALE_VOICE: StudioVoiceId = 'Charon';
export const STUDIO_SPEECH_MODEL = 'gemini-3.8-flash-tts';

export function studioVoice(value: string) {
  return STUDIO_VOICES.find(voice => voice.id === value);
}

export function narrationDirection(voiceId: string) {
  const voice = studioVoice(voiceId);
  if (!voice) throw new Error('Unsupported studio voice.');
  return `${voice.direction} Let the emotion of each passage colour the delivery (tender, tense, joyful, solemn or hopeful, as the text calls for) without overacting. Keep the same vocal identity and recording tone throughout. Read the supplied script exactly, without additions, explanations, sound effects or background music. Pronounce the script in its written language.`;
}

/**
 * The voices BooksAtlas narrates audiobooks with (owner decision 2026-12-24): Kokoro for English and Piper for Dutch,
 * French, Spanish and Portuguese, recorded by the owner on the BooksAtlas computer (tools/local-narrator). Authors
 * hear each one from /audio/voices/<sample>.mp3 before they ask for an audiobook. `id` is what the narrator takes
 * as --voice.
 */
export const NARRATOR_VOICES = [
  { id: 'af_heart', name: 'Heart', lang: 'en', accent: 'American', gender: 'Female', recommended: true },
  { id: 'af_bella', name: 'Bella', lang: 'en', accent: 'American', gender: 'Female', recommended: false },
  { id: 'af_nicole', name: 'Nicole', lang: 'en', accent: 'American', gender: 'Female', recommended: false },
  { id: 'am_michael', name: 'Michael', lang: 'en', accent: 'American', gender: 'Male', recommended: true },
  { id: 'am_fenrir', name: 'Fenrir', lang: 'en', accent: 'American', gender: 'Male', recommended: false },
  { id: 'am_puck', name: 'Puck', lang: 'en', accent: 'American', gender: 'Male', recommended: false },
  { id: 'bf_emma', name: 'Emma', lang: 'en', accent: 'British', gender: 'Female', recommended: true },
  { id: 'bf_isabella', name: 'Isabella', lang: 'en', accent: 'British', gender: 'Female', recommended: false },
  { id: 'bm_george', name: 'George', lang: 'en', accent: 'British', gender: 'Male', recommended: true },
  { id: 'bm_fable', name: 'Fable', lang: 'en', accent: 'British', gender: 'Male', recommended: false },
  { id: 'bm_lewis', name: 'Lewis', lang: 'en', accent: 'British', gender: 'Male', recommended: false },
  { id: 'nl_BE-nathalie-medium', name: 'Nathalie', lang: 'nl', accent: 'Flemish', gender: 'Female', recommended: true },
  { id: 'fr_FR-siwis-medium', name: 'Siwis', lang: 'fr', accent: 'French', gender: 'Female', recommended: true },
  { id: 'es_ES-davefx-medium', name: 'Dave', lang: 'es', accent: 'Spanish', gender: 'Male', recommended: true },
  { id: 'pt_PT-tugao-medium', name: 'Tugão', lang: 'pt', accent: 'Portuguese', gender: 'Male', recommended: true },
] as const;

export type NarratorVoiceId = typeof NARRATOR_VOICES[number]['id'];
export const isNarratorVoice = (v: unknown): v is NarratorVoiceId => NARRATOR_VOICES.some((x) => x.id === v);
export const narratorVoice = (v: string) => NARRATOR_VOICES.find((x) => x.id === v);
