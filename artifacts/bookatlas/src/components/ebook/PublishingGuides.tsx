import { useEffect, useState } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { ChevronDown, ListChecks } from 'lucide-react';
import { useT } from '../../i18n';
import { CheckBox, SelectBox } from '../ui/select-box';
import { GUIDES, itemsOf } from './guides';

/** The author's chosen guide and ticked steps, kept on this device only. */
const KEY = 'bookatlas:publishing-guide';
type Saved = { guide: string; done: Record<string, string[]> };
const load = (): Saved => {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null; if (s && typeof s.done === 'object') return s; } catch { /* private mode */ }
  return { guide: '', done: {} };
};

/** Publishing guide templates: the author chooses one and works through its checklist. */
export function PublishingGuides() {
  const { t } = useT();
  const [saved, setSaved] = useState<Saved>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } }, [saved]);

  const guide = GUIDES.find((g) => g.id === saved.guide) ?? null;
  const done = new Set(guide ? saved.done[guide.id] ?? [] : []);
  const all = guide ? itemsOf(guide) : [];
  const count = all.filter((id) => done.has(id)).length;
  const toggle = (id: string, on: boolean) => guide && setSaved((s) => {
    const mine = new Set(s.done[guide.id] ?? []);
    if (on) mine.add(id); else mine.delete(id);
    return { ...s, done: { ...s.done, [guide.id]: [...mine] } };
  });

  return (
    <section aria-labelledby="guides-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="guides-title" className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900"><ListChecks className="h-5 w-5 text-indigo-600" aria-hidden />{t('Publishing guides')}</h2>
          <p className="mt-1 text-sm text-slate-600">{t('Step-by-step checklists from manuscript to eBook, print book and audiobook. Choose the one that fits your book.')}</p>
        </div>
        <SelectBox aria-label={t('Choose a guide')} value={saved.guide} onChange={(e) => setSaved((s) => ({ ...s, guide: e.target.value }))}
          placeholder={t('Choose a guide')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-80">
          {GUIDES.map((g) => <option key={g.id} value={g.id}>{t(g.title)}</option>)}
        </SelectBox>
      </div>

      {guide && (
        <div className="mt-4">
          <p className="text-sm text-slate-700">{t(guide.summary)}</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={count} aria-label={t('Guide progress')}>
              <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${all.length ? (count / all.length) * 100 : 0}%` }} />
            </div>
            <span className="shrink-0 text-xs font-semibold text-slate-700">{t('{done} of {total} done', { done: count, total: all.length })}</span>
            {count > 0 && (
              <button type="button" onClick={() => setSaved((s) => ({ ...s, done: { ...s.done, [guide.id]: [] } }))} className="shrink-0 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer">{t('Start over')}</button>
            )}
          </div>
          <Accordion.Root type="multiple" className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {guide.steps.map((step, n) => {
              const ids = step.items.map((_, i) => `${step.id}.${i}`);
              const stepDone = ids.filter((id) => done.has(id)).length;
              return (
                <Accordion.Item key={step.id} value={step.id}>
                  <Accordion.Header>
                    <Accordion.Trigger className="group flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-900 hover:bg-slate-50 cursor-pointer">
                      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${stepDone === ids.length ? 'bg-emerald-600 text-white' : 'bg-indigo-50 text-indigo-700'}`}>{n + 1}</span>
                      <span className="min-w-0 flex-1">{t(step.title)}</span>
                      <span className="shrink-0 text-xs font-medium text-slate-500">{stepDone}/{ids.length}</span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="px-4 pb-4">
                    <ul className="space-y-2.5">
                      {step.items.map((item, i) => {
                        const id = `${step.id}.${i}`;
                        return (
                          <li key={id}>
                            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                              <CheckBox checked={done.has(id)} onChange={(e) => toggle(id, e.target.checked)} className="mt-0.5" />
                              <span className={done.has(id) ? 'text-slate-500 line-through decoration-slate-300' : ''}>{t(item)}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </Accordion.Content>
                </Accordion.Item>
              );
            })}
          </Accordion.Root>
        </div>
      )}
    </section>
  );
}
