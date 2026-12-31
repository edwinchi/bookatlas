import React, { useEffect, useRef, useState } from 'react';
import * as NavigationMenu from '@radix-ui/react-navigation-menu';
import * as Accordion from '@radix-ui/react-accordion';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { useT } from '../i18n';

export interface NavMenuItem {
  label: string;
  description?: string;
  icon?: React.ElementType;
  href?: string;
  onSelect?: () => void;
  /** Shown as a planned, not-yet-clickable entry (e.g. "Soon"); with an action (e.g. "New") it is a label. */
  badge?: string;
  /** Categories: how many titles it holds; 0 is shown quieter, undefined (not loaded yet) shows nothing. */
  count?: number;
}

/** A department of the store: chosen on the left, its categories shown next to it. */
export interface NavDepartment { id: string; label: string; description: string; icon: React.ElementType; items: NavMenuItem[] }

/** A part of the site shown beside the departments, with links straight into it (Inner Atlas). */
export interface NavSpotlight { label: string; description: string; note?: string; action: string; href: string; icon: React.ElementType; items: NavMenuItem[] }

export interface NavMenuGroup {
  heading?: string;
  items: NavMenuItem[];
  /** Wide menus: a grid of short links (categories, book types), or of entries when they have descriptions. */
  columns?: 2 | 3 | 4;
  /** Wide menus: shown as cards in the side column (a guide, what is new). */
  feature?: boolean;
}

export interface SiteMenu {
  label: string;
  groups: NavMenuGroup[];
  /**
   * A wide panel across the menu row (owner request 2026-11-23): groups side by side as columns, feature groups as
   * cards on the right, and `top` (e.g. a search field) above them. The row's container must be positioned.
   */
  mega?: boolean;
  /** Wide menus: departments with their categories (owner request 2026-12-30), instead of `groups`. */
  departments?: NavDepartment[];
  spotlight?: NavSpotlight;
  top?: React.ReactNode;
  /** Wide menus: a row of short links under `top` (the shop's sections), shown as chips. */
  quickLinks?: NavMenuItem[];
  /** Narrow menus: which edge the panel lines up with, and its width. */
  align?: 'left' | 'right';
  width?: string;
}

const LINK_GRID: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 xl:grid-cols-4' };
const ENTRY_GRID: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };
const badgeCls = 'ml-auto shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800';

/** A menu entry as a link or a button; Radix closes the menu when it is chosen. */
function ItemLink({ item, className, children, title }: { item: NavMenuItem; className: string; children: React.ReactNode; title?: string }) {
  return (
    <NavigationMenu.Link asChild>
      {item.href
        ? <a data-nav-item href={item.href} className={className} title={title}>{children}</a>
        : <button data-nav-item type="button" onClick={item.onSelect} className={className} title={title}>{children}</button>}
    </NavigationMenu.Link>
  );
}

/** An entry with an icon and a description. */
function Entry({ item }: { item: NavMenuItem }) {
  const Icon = item.icon;
  const body = (
    <>
      {Icon && (
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover/item:bg-indigo-600 group-hover/item:text-white group-focus-visible/item:bg-indigo-600 group-focus-visible/item:text-white">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900">{item.label}</span>
        {item.description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{item.description}</span>}
      </span>
    </>
  );
  // A badge without an action is a coming-soon placeholder.
  if (item.badge && !item.onSelect && !item.href) {
    return <li className="flex items-start gap-3 rounded-xl px-2 py-2.5 opacity-70">{body}<span className={badgeCls}>{item.badge}</span></li>;
  }
  return (
    <li>
      <ItemLink item={item} className="group/item flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
        {body}{item.badge && <span className={badgeCls}>{item.badge}</span>}
      </ItemLink>
    </li>
  );
}

function FeatureCard({ item }: { item: NavMenuItem }) {
  const Icon = item.icon;
  return (
    <ItemLink item={item} className="group/card block w-full rounded-2xl p-2 text-left outline-none transition-colors hover:bg-white focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
      <span className="flex h-24 items-center justify-center rounded-xl bg-[radial-gradient(ellipse_at_30%_20%,rgba(251,191,36,0.35),transparent_60%),linear-gradient(135deg,#232272,#4338ca)] text-amber-200 shadow-inner">
        {Icon && <Icon className="h-9 w-9 transition-transform duration-200 group-hover/card:scale-110 motion-reduce:transition-none" aria-hidden />}
      </span>
      {/* The title comes first for screen readers; the small label shows above it. */}
      <span className="flex flex-col">
        <span className="mt-0.5 block text-sm font-semibold leading-snug text-slate-900">{item.label}</span>
        {item.badge && <span className="order-first mt-2 block text-[10px] font-bold uppercase tracking-widest text-indigo-700">{item.badge}</span>}
        {item.description && <span className="mt-0.5 block text-xs leading-snug text-slate-500">{item.description}</span>}
      </span>
    </ItemLink>
  );
}

function CategoryLink({ item }: { item: NavMenuItem }) {
  const { formatNumber } = useT();
  return (
    <ItemLink item={item} className="group/cat flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-indigo-50 focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
      <span className={`min-w-0 flex-1 font-medium leading-snug group-hover/cat:text-indigo-800 ${item.count === 0 ? 'text-slate-500' : 'text-slate-800'}`}>{item.label}</span>
      {!!item.count && <span className="shrink-0 text-xs tabular-nums text-slate-500">{formatNumber(item.count)}</span>}
    </ItemLink>
  );
}

function Spotlight({ spotlight, onDone }: { spotlight: NavSpotlight; onDone?: () => void }) {
  const Icon = spotlight.icon;
  // On phones the menu is not a Radix navigation menu: plain links that close it.
  const link = (item: NavMenuItem, className: string, children: React.ReactNode) => (onDone
    ? <a href={item.href} onClick={onDone} className={className}>{children}</a>
    : <ItemLink item={item} className={className}>{children}</ItemLink>);
  return (
    <section aria-label={spotlight.label} className="flex h-full flex-col rounded-2xl bg-[radial-gradient(ellipse_at_85%_0%,rgba(251,191,36,0.28),transparent_55%),linear-gradient(160deg,#1e1b4b,#312e81)] p-5 text-white" data-testid="menu-inner-atlas">
      <p className="flex items-center gap-2 text-lg font-bold"><Icon className="h-5 w-5 text-amber-300" aria-hidden />{spotlight.label}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-indigo-100">{spotlight.description}</p>
      <ul className="mt-3 -mx-2 flex-1">
        {spotlight.items.map((item) => {
          const ItemIcon = item.icon;
          return (
            <li key={item.label}>
              {link(item, 'group/spot flex min-h-10 items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300', <>
                {ItemIcon && <ItemIcon className="h-4 w-4 shrink-0 text-amber-200" aria-hidden />}<span className="min-w-0 flex-1">{item.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-indigo-300 transition-transform group-hover/spot:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
              </>)}
            </li>
          );
        })}
      </ul>
      {link({ label: spotlight.action, href: spotlight.href }, 'mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 outline-none transition-colors hover:bg-amber-300 focus-visible:ring-2 focus-visible:ring-white', <>{spotlight.action}<ArrowRight className="h-4 w-4" aria-hidden /></>)}
      {spotlight.note && <p className="mt-2 text-center text-xs text-indigo-200">{spotlight.note}</p>}
    </section>
  );
}

/**
 * The store's departments (owner request 2026-12-30): Radix vertical tabs on the left, the categories of the chosen
 * one beside them, Inner Atlas on the right. Pointing at a department opens it after a moment, so the pointer can
 * cross the others on its way to the categories; Right goes from a department into its categories, Left goes back.
 */
function DepartmentPanel({ menu }: { menu: SiteMenu }) {
  const { t } = useT();
  const departments = menu.departments!;
  const [value, setValue] = useState(departments[0]!.id);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const point = (id: string) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setValue(id), 110); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const from = document.activeElement as HTMLElement | null;
    if (e.key === 'ArrowRight' && from?.getAttribute('role') === 'tab') {
      e.preventDefault(); e.stopPropagation(); e.currentTarget.querySelector<HTMLElement>('[role=tabpanel][data-state=active] [data-nav-item]')?.focus();
    } else if (e.key === 'ArrowLeft' && from?.closest('[role=tabpanel]')) {
      e.preventDefault(); e.stopPropagation(); e.currentTarget.querySelector<HTMLElement>('[role=tab][data-state=active]')?.focus();
    }
  };
  return (
    <div data-testid="bookstore-menu">
      <div className="px-6 pt-5">{menu.top}</div>
      <Tabs.Root orientation="vertical" value={value} onValueChange={setValue} onKeyDownCapture={onKeyDown} className="flex min-h-[23rem] border-t border-slate-100">
        <Tabs.List aria-label={t('Departments')} className="w-60 shrink-0 space-y-0.5 border-r border-slate-100 bg-slate-50/70 p-3 xl:w-64">
          {departments.map((d) => (
            <Tabs.Trigger key={d.id} value={d.id} data-nav-item onPointerEnter={(e) => { if (e.pointerType === 'mouse') point(d.id); }} onPointerLeave={() => window.clearTimeout(timer.current)}
              className="group/dep flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 outline-none transition-colors hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-indigo-500 data-[state=active]:bg-white data-[state=active]:text-indigo-800 data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-slate-200 cursor-pointer">
              <d.icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-slate-400 group-data-[state=active]/dep:text-indigo-600" aria-hidden />
              <span className="min-w-0 flex-1 leading-snug">{d.label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-indigo-500 opacity-0 group-data-[state=active]/dep:opacity-100" aria-hidden />
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {departments.map((d) => (
          <Tabs.Content key={d.id} value={d.id} tabIndex={-1} className="min-w-0 flex-1 p-5 outline-none">
            <h3 className="px-3 text-base font-bold text-slate-900">{d.label}</h3>
            <p className="mb-3 px-3 text-sm text-slate-500">{d.description}</p>
            <ul className="grid gap-x-3 sm:grid-cols-2">{d.items.map((item) => <li key={item.label}><CategoryLink item={item} /></li>)}</ul>
          </Tabs.Content>
        ))}
        {menu.spotlight && <aside className="w-72 shrink-0 p-4 pl-0"><Spotlight spotlight={menu.spotlight} /></aside>}
      </Tabs.Root>
      {menu.quickLinks && (
        <ul className="flex flex-wrap items-center gap-x-1 rounded-b-3xl border-t border-slate-100 bg-slate-50/70 px-4 py-2" aria-label={t('Shop')}>
          {menu.quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.label}>
                <ItemLink item={item} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 outline-none transition-colors hover:bg-white hover:text-indigo-800 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                  {Icon && <Icon className="h-4 w-4 text-indigo-600" aria-hidden />}{item.label}
                </ItemLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MegaPanel({ menu }: { menu: SiteMenu }) {
  const { t } = useT();
  const features = menu.groups.filter((g) => g.feature).flatMap((g) => g.items);
  return (
    <div className="flex">
      <div className="min-w-0 flex-1 p-6">
        {menu.top}
        {menu.quickLinks && (
          <ul className="-mt-1 mb-6 flex flex-wrap gap-2" aria-label={t('Shop')}>
            {menu.quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <ItemLink item={item} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                    {Icon && <Icon className="h-3.5 w-3.5 text-indigo-600" aria-hidden />}{item.label}
                  </ItemLink>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex gap-8">
          {menu.groups.filter((g) => !g.feature).map((group, g) => {
            const entries = group.items.some((i) => i.description);
            // Plain names (categories, book types): short links, in a grid or a column.
            const links = !entries && !group.items.some((i) => i.icon);
            return (
              <div key={group.heading ?? g} className={group.columns ? 'min-w-0 flex-[2]' : 'min-w-0 flex-1'}>
                {group.heading && <p className="mb-2 border-b border-slate-100 pb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">{group.heading}</p>}
                <ul className={group.columns ? `grid gap-x-4 ${entries ? ENTRY_GRID[group.columns] : LINK_GRID[group.columns]}` : ''}>
                  {group.items.map((item) => (links
                    ? (
                      <li key={item.label}>
                        <ItemLink item={item} title={item.label} className="block w-full rounded-lg px-2 py-1 text-left text-sm font-medium leading-snug text-slate-700 outline-none transition-colors hover:bg-indigo-50 hover:text-indigo-800 focus-visible:bg-indigo-50 focus-visible:text-indigo-800 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{item.label}</ItemLink>
                      </li>
                    )
                    : <Entry key={item.label} item={item} />))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
      {features.length > 0 && (
        <aside className="w-64 shrink-0 space-y-3 rounded-br-3xl border-l border-slate-100 bg-slate-50 p-5">
          {features.map((item) => <FeatureCard key={item.label} item={item} />)}
        </aside>
      )}
    </div>
  );
}

function NarrowPanel({ menu }: { menu: SiteMenu }) {
  return (
    <>
      {menu.groups.map((group, g) => (
        <div key={group.heading ?? g} className={g ? 'mt-1 border-t border-slate-100 pt-1' : ''}>
          {group.heading && <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">{group.heading}</p>}
          <ul>{group.items.map((item) => <Entry key={item.label} item={item} />)}</ul>
        </div>
      ))}
    </>
  );
}

/** Up and Down move between the entries of an open panel (Radix moves between menus with Left and Right). */
const onPanelKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
  // The departments (tabs) move among themselves with Up and Down.
  if (e.defaultPrevented || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-nav-item]:not([role=tab])'));
  if (!list.length) return;
  e.preventDefault();
  const at = list.indexOf(document.activeElement as HTMLElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
  list[next]?.focus();
};

/**
 * The header's menu row (Radix Navigation Menu): opens on hover or click, Left and Right move between menus, Down
 * enters the open panel, Escape closes it and returns to its button. Wide menus span the row; narrow ones drop down.
 */
export function SiteNavMenu({ menus, label }: { menus: SiteMenu[]; label?: string }) {
  const { t } = useT();
  const [value, setValue] = useState('');
  const enter = (e: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    setValue(id);
    // Radix names the panel (aria-controls) once it is open, so look it up after it has opened.
    const trigger = e.currentTarget;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const content = trigger.getAttribute('aria-controls');
      (content ? document.getElementById(content) : null)?.querySelector<HTMLElement>('[data-nav-item]')?.focus();
    }));
  };
  return (
    <NavigationMenu.Root aria-label={label ?? t('Site')} value={value} onValueChange={setValue} delayDuration={80} skipDelayDuration={400} className={menus.some((m) => m.mega) ? 'static [&>div]:!static' : 'relative'}>
      <NavigationMenu.List className="flex items-center gap-0.5">
        {menus.map((menu) => (
          <NavigationMenu.Item key={menu.label} value={menu.label} className={menu.mega ? 'static' : 'relative'}>
            <NavigationMenu.Trigger
              onKeyDown={(e) => enter(e, menu.label)}
              className="group flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-2 text-sm font-semibold text-slate-800 outline-none transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 data-[state=open]:bg-emerald-50 data-[state=open]:text-emerald-800 cursor-pointer xl:px-2"
            >
              {menu.label}
              {/* Eight menus: below 1180 px the arrows make room for the words. */}
              <ChevronDown className="hidden h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none min-[1180px]:block" aria-hidden />
            </NavigationMenu.Trigger>
            <NavigationMenu.Content
              onKeyDown={onPanelKeyDown}
              className={menu.mega
                ? 'absolute inset-x-4 top-full z-50 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-b-3xl border border-t-0 border-slate-200 bg-white shadow-2xl shadow-slate-900/15 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:slide-in-from-top-1 data-[state=open]:duration-150 xl:inset-x-6'
                : `absolute top-full z-50 mt-1 ${menu.width ?? 'w-80'} ${menu.align === 'right' ? 'right-0' : 'left-0'} rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl shadow-slate-900/10 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:slide-in-from-top-1 data-[state=open]:duration-150`}
            >
              {menu.departments ? <DepartmentPanel menu={menu} /> : menu.mega ? <MegaPanel menu={menu} /> : <NarrowPanel menu={menu} />}
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
    </NavigationMenu.Root>
  );
}

/**
 * The phone menu's sections (Radix Accordion): each opens the same entries as the matching menu on large screens.
 * `onDone` closes the phone menu after a choice.
 */
export function MobileNavSections({ menus, onDone }: { menus: SiteMenu[]; onDone: () => void }) {
  const { t, formatNumber } = useT();
  return (
    <Accordion.Root type="single" collapsible>
      {menus.map((menu) => (
        <Accordion.Item key={menu.label} value={menu.label}>
          <Accordion.Header>
            <Accordion.Trigger className="group flex min-h-12 w-full items-center justify-between px-1 text-left text-base font-semibold text-slate-900 data-[state=open]:text-indigo-700">
              {menu.label}
              <ChevronDown className="h-5 w-5 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none" aria-hidden />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="pb-2">
            {menu.departments && (
              <Accordion.Root type="single" collapsible className="mb-1">
                {menu.departments.map((d) => (
                  <Accordion.Item key={d.id} value={d.id} className="border-b border-slate-100 last:border-b-0">
                    <Accordion.Header>
                      <Accordion.Trigger className="group flex min-h-12 w-full items-center gap-3 px-2 text-left text-sm font-semibold text-slate-900">
                        <d.icon className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden /><span className="min-w-0 flex-1">{d.label}</span>
                        <ChevronDown className="h-4 w-4 text-slate-500 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none" aria-hidden />
                      </Accordion.Trigger>
                    </Accordion.Header>
                    <Accordion.Content className="pb-2">
                      <ul>
                        {d.items.map((item) => (
                          <li key={item.label}>
                            <button type="button" onClick={() => { onDone(); item.onSelect?.(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg py-1.5 pl-10 pr-2 text-left text-sm text-slate-800 hover:bg-slate-50 focus-visible:bg-slate-50">
                              <span className="min-w-0 flex-1">{item.label}</span>{!!item.count && <span className="text-xs tabular-nums text-slate-500">{formatNumber(item.count)}</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </Accordion.Content>
                  </Accordion.Item>
                ))}
              </Accordion.Root>
            )}
            {menu.spotlight && <div className="my-2"><Spotlight spotlight={menu.spotlight} onDone={onDone} /></div>}
            {[...(menu.quickLinks ? [{ heading: t('Shop'), items: menu.quickLinks }] : []), ...menu.groups].map((group: NavMenuGroup, g) => (
              <div key={group.heading ?? g} className={g ? 'mt-1 border-t border-slate-100 pt-1' : ''}>
                {group.heading && <p className="px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-slate-400">{group.heading}</p>}
                <ul className={!group.items.some((i) => i.description || i.icon) ? 'grid grid-cols-2 gap-x-2' : ''}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const body = (
                      <>
                        {Icon && (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900">{item.label}</span>
                          {item.description && <span className="block text-xs leading-snug text-slate-500">{item.description}</span>}
                        </span>
                        {item.badge && <span className={badgeCls}>{item.badge}</span>}
                      </>
                    );
                    const cls = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-slate-50 focus-visible:bg-slate-50';
                    if (item.badge && !item.onSelect && !item.href) return <li key={item.label} className={`${cls} opacity-70`}>{body}</li>;
                    return (
                      <li key={item.label}>
                        {item.href
                          ? <a href={item.href} onClick={onDone} className={cls}>{body}</a>
                          : <button type="button" onClick={() => { onDone(); item.onSelect?.(); }} className={cls}>{body}</button>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
