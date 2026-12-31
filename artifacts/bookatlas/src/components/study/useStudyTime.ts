import { useEffect, useRef } from 'react';
import { useEbookApi } from '../ebook/ebookApi';

const IDLE_MS = 5 * 60_000;
/** Time with a paper open counts as reading time (streak, goals and invites): only while the page is visible and in use. */
export function useStudyTime(on: boolean) {
  const { recordReadingSession } = useEbookApi();
  const record = useRef(recordReadingSession);
  record.current = recordReadingSession;
  useEffect(() => {
    if (!on) return;
    let seconds = 0, started = new Date().toISOString(), used = Date.now();
    const touch = () => { used = Date.now(); };
    const save = () => {
      if (seconds < 30) return;
      const body = { bookId: 'study-paper', startedAt: started, seconds, paragraphs: 0, words: 0, device: window.innerWidth < 640 ? 'phone' : 'desktop' };
      seconds = 0; started = new Date().toISOString();
      void record.current(body).catch(() => undefined);
    };
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - used < IDLE_MS) seconds += 1;
      if (seconds >= 300) save();
    }, 1000);
    const hidden = () => { if (document.visibilityState === 'hidden') save(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearInterval(tick); save();
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [on]);
}
