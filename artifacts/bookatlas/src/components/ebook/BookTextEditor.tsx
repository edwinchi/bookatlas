import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, Loader2, Save, Send, X } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../ui/alert-dialog';
import { SelectBox } from '../ui/select-box';
import type { useEbookApi } from './ebookApi';
import { useT } from '../../i18n';

type Chapter = { title: string; content: string[]; headings: number[] };

/**
 * Edit a published book's text (owner request 2026-12-04): chapter titles and paragraphs, for the book's author or an
 * administrator. "Save draft" keeps the changes private; "Publish changes" puts them in front of readers at once.
 * Paragraphs are changed, not added or removed, so reading places, notes and the audiobook's highlighting stay right.
 */
export function BookTextEditor({ api, bookId, title, open, onOpenChange, onPublished }: {
  api: ReturnType<typeof useEbookApi>; bookId: string; title: string; open: boolean;
  onOpenChange: (open: boolean) => void; onPublished?: () => void;
}) {
  const { t } = useT();
  const [published, setPublished] = useState<Chapter[] | null>(null);
  const [edited, setEdited] = useState<Chapter[] | null>(null);
  const [savedDraft, setSavedDraft] = useState<string | null>(null);
  const [chapter, setChapter] = useState(0);
  const [busy, setBusy] = useState<'load' | 'save' | 'publish' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  // What the manuscript checks corrected on publishing, and what they left for the author (textQuality.ts).
  const [quality, setQuality] = useState<{ changes: string[]; notes: string[] } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBusy('load'); setMessage(null);
    api.bookText(bookId).then((r) => {
      if (cancelled) return;
      setPublished(r.chapters);
      const start = r.draft ? r.chapters.map((c, i) => ({ ...c, title: r.draft![i]?.title ?? c.title, content: r.draft![i]?.content ?? c.content })) : r.chapters;
      setEdited(start);
      setSavedDraft(r.draft ? JSON.stringify(start) : null);
      if (r.draft) setMessage({ ok: true, text: t('Your saved changes are loaded. They are not published yet.') });
    }).catch((e) => { if (!cancelled) setMessage({ ok: false, text: e instanceof Error ? e.message : t('The text could not be loaded.') }); })
      .finally(() => { if (!cancelled) setBusy(null); });
    return () => { cancelled = true; };
  }, [open, bookId]);

  const current = JSON.stringify(edited);
  const unsaved = !!edited && current !== (savedDraft ?? JSON.stringify(published));
  const hasDraft = !!savedDraft && savedDraft !== JSON.stringify(published);
  const changedIn = useMemo(() => (edited && published ? edited.map((c, i) => c.title !== published[i]!.title || c.content.some((p, j) => p !== published[i]!.content[j])) : []), [edited, published]);

  const setText = (j: number, text: string) => setEdited((e) => e && e.map((c, i) => (i === chapter ? { ...c, content: c.content.map((p, k) => (k === j ? text : p)) } : c)));
  const setTitle = (text: string) => setEdited((e) => e && e.map((c, i) => (i === chapter ? { ...c, title: text } : c)));

  const save = async () => {
    if (!edited) return;
    setBusy('save'); setMessage(null);
    try {
      await api.saveBookText(bookId, edited.map((c) => ({ title: c.title, content: c.content })));
      setSavedDraft(current);
      setMessage({ ok: true, text: t('Draft saved. Readers still see the published text until you publish.') });
    } catch (e) { setMessage({ ok: false, text: e instanceof Error ? e.message : t('The draft could not be saved.') }); }
    finally { setBusy(null); }
  };

  const publish = async () => {
    if (!edited) return;
    setBusy('publish'); setMessage(null); setConfirm(false); setQuality(null);
    try {
      if (unsaved) { await api.saveBookText(bookId, edited.map((c) => ({ title: c.title, content: c.content }))); setSavedDraft(current); }
      const r = await api.publishBookText(bookId);
      setPublished(edited); setSavedDraft(null);
      const changes = r.quality?.changes.map((c) => c.message) ?? [], notes = r.quality?.notes.map((c) => c.message) ?? [];
      setQuality(changes.length || notes.length ? { changes, notes } : null);
      if (changes.length) {
        // Show the corrected text, as readers now see it.
        const fresh = await api.bookText(bookId);
        setPublished(fresh.chapters); setEdited(fresh.chapters);
      }
      setMessage({ ok: true, text: r.narrated && r.changedChapters.length
        ? t('Published. Readers see the new text now. The audiobook still reads the old words in the changed chapters; narrate the book again when you are done editing.')
        : t('Published. Readers see the new text now.') });
      onPublished?.();
    } catch (e) { setMessage({ ok: false, text: e instanceof Error ? e.message : t('The changes could not be published.') }); }
    finally { setBusy(null); }
  };

  const close = (next: boolean) => {
    if (!next && unsaved && !window.confirm(t('You have unsaved changes. Close without saving?'))) return;
    onOpenChange(next);
  };
  const c = edited?.[chapter];
  const headings = new Set(c?.headings ?? []);

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/60" />
        <Dialog.Content className="fixed inset-0 z-[91] flex flex-col bg-white sm:inset-4 sm:rounded-2xl" aria-describedby={undefined}>
          <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 sm:px-5 sm:py-3">
            <Dialog.Title className="min-w-0 flex-1 truncate font-serif text-base font-bold text-slate-900 sm:text-lg">{t('Edit the text: {title}', { title })}</Dialog.Title>
            <button type="button" onClick={() => void save()} disabled={!!busy || !unsaved}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
              {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Save className="h-3.5 w-3.5" aria-hidden />}{t('Save draft')}
            </button>
            <button type="button" onClick={() => setConfirm(true)} disabled={!!busy || (!unsaved && !hasDraft)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer">
              {busy === 'publish' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}{t('Publish changes')}
            </button>
            <Dialog.Close aria-label={t('Close')} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="h-5 w-5" aria-hidden /></Dialog.Close>
          </header>

          {message && <p role={message.ok ? 'status' : 'alert'} className={`flex items-start gap-1.5 px-3 py-2 text-xs sm:px-5 ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-800'}`}>{message.ok && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}{message.text}</p>}

          {quality && (

            <div className="max-h-40 overflow-y-auto border-b border-slate-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 sm:px-5">

              {quality.changes.length > 0 && <><p className="font-semibold">{t('Corrected before publishing:')}</p><ul className="ml-4 list-disc">{quality.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></>}

              {quality.notes.length > 0 && <><p className="mt-1 font-semibold">{t('Please check these yourself:')}</p><ul className="ml-4 list-disc">{quality.notes.map((c, i) => <li key={i}>{c}</li>)}</ul></>}

            </div>

          )}

          {busy === 'load' || !edited || !c ? (
            <p className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t('Loading…')}</p>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-3 py-3 sm:px-5">
                <label className="block min-w-[12rem] flex-1 text-xs font-semibold text-slate-700">{t('Chapter')}
                  <SelectBox className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={String(chapter)} onChange={(e) => setChapter(Number(e.target.value))}>
                    {edited.map((ch, i) => <option key={i} value={i}>{`${i + 1}. ${ch.title}${changedIn[i] ? ' •' : ''}`}</option>)}
                  </SelectBox>
                </label>
                <p className="text-[11px] text-slate-500">{t('• = changed. Edit the words of each paragraph; to add or remove paragraphs or pictures, upload a new version.')}</p>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
                <div className="mx-auto max-w-3xl space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">{t('Chapter title')}
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-serif text-lg font-bold text-slate-900" value={c.title} onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  {c.content.map((p, j) => (
                    <textarea key={`${chapter}-${j}`} value={p} onChange={(e) => setText(j, e.target.value)}
                      aria-label={headings.has(j) ? t('Heading {n}', { n: j + 1 }) : t('Paragraph {n}', { n: j + 1 })}
                      rows={headings.has(j) ? 1 : Math.min(14, Math.max(2, Math.ceil(p.length / 90)))}
                      className={`block w-full resize-y rounded-lg border px-3 py-2 leading-relaxed text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 ${headings.has(j) ? 'border-indigo-200 bg-indigo-50/40 font-sans text-sm font-bold' : 'border-slate-200 font-serif text-[15px]'} ${published && p !== published[chapter]!.content[j] ? 'ring-2 ring-amber-200' : ''}`} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <AlertDialog open={confirm} onOpenChange={setConfirm}>
            <AlertDialogContent className="z-[100] max-w-md rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-serif">{t('Publish your changes?')}</AlertDialogTitle>
                <AlertDialogDescription>{t('Readers see the new text straight away. The previous text is kept as a backup.')}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={() => void publish()}>{t('Publish changes')}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The "Edit the text" button with its editor, for a published book's card on the Publish page. */
export function EditBookTextButton({ api, bookId, title }: { api: ReturnType<typeof useEbookApi>; bookId: string; title: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4">
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
        <Save className="h-3.5 w-3.5" aria-hidden />{t('Edit the text')}
      </button>
      <BookTextEditor api={api} bookId={bookId} title={title} open={open} onOpenChange={setOpen} />
    </div>
  );
}
