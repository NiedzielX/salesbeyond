import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowUpRight, CalendarDays, LayoutDashboard, RefreshCw, Save, ShieldCheck} from 'lucide-react';
import {clubPresentationIds, resolveClubPresentation, type ClubPresentationId} from '../data/clubPresentation';
import {eventCatalog, seatsForEvent} from '../data/event';
import {defaultClubWorkspaceDraft, validateClubWorkspaceDraft, readClubWorkspaceDraft, saveClubWorkspaceDraft, parseWorkspaceAmount, formatWorkspaceAmount, type ClubWorkspaceDraft} from '../domain/clubWorkspaceDraft';
import {useWorkspaceInventory} from './useWorkspaceInventory';
import {useI18n} from './I18nProvider';
import ClubDraftTransfer from './ClubDraftTransfer';
import './clubWorkspace.css';

type Context = {clubId: ClubPresentationId; eventId: string};
type Form = {title: string; dateLabel: string; salesState: ClubWorkspaceDraft['salesState']; ticketTypes: {id: string; label: string; amount: string}[]};
function contextFromUrl(): Context {
  const query = new URLSearchParams(location.search), club = query.get('club');
  return {clubId: clubPresentationIds.includes(club as ClubPresentationId) ? club as ClubPresentationId : 'poznan-demo', eventId: eventCatalog.find(e => e.id === query.get('event'))?.id ?? eventCatalog[0].id};
}
function toForm(draft: ClubWorkspaceDraft): Form {
  return {title: draft.title, dateLabel: draft.dateLabel, salesState: draft.salesState, ticketTypes: draft.ticketTypes.map(type => ({id: type.id, label: type.label, amount: formatWorkspaceAmount(type.adjustmentMinor)}))};
}
function contextUrl(context: Context, locale: string, workspace: boolean) {
  const query = new URLSearchParams({event: context.eventId, club: context.clubId, lang: locale});
  if (workspace) query.set('workspace', 'club');
  return `/?${query}`;
}

export default function ClubWorkspace() {
  const {t, locale, setLocale, money, count} = useI18n();
  const [context, setContext] = useState(contextFromUrl);
  const {clubId, eventId} = context;
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [revision, setRevision] = useState(0);
  const [readRevision, setReadRevision] = useState(0);
  const [notice, setNotice] = useState<'saved' | 'resetDone' | 'saveError' | 'invalid' | null>(null);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const formElement = useRef<HTMLFormElement>(null);
  const saved = useMemo(() => Object.fromEntries(eventCatalog.map(event => {
    try { return [event.id, readClubWorkspaceDraft(window.localStorage, clubId, event.id)]; }
    catch { return [event.id, null]; }
  })), [clubId, revision]);
  const fallback = useMemo(() => defaultClubWorkspaceDraft(clubId, eventId)!, [clubId, eventId]);
  const initialForm = useMemo(() => toForm(saved[eventId] ?? fallback), [saved, eventId, fallback]);
  const key = `${clubId}:${eventId}`, form = forms[key] ?? initialForm;
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const inventory = useWorkspaceInventory(eventId, readRevision);
  const totals = useMemo(() => {
    if (!inventory.data?.sections?.length) return null;
    let total = 0, available = 0;
    for (const section of inventory.data.sections) {
      total += section.total; available += section.available;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(available) || section.available > section.total) return null;
    }
    return {total, available, other: total - available};
  }, [inventory.data]);
  const minimumBase = useMemo(() => {
    let minimum = Infinity;
    for (const seat of seatsForEvent(eventId)) minimum = Math.min(minimum, Math.round(seat.price * 100));
    return minimum;
  }, [eventId]);
  useEffect(() => {
    const onPop = () => { setContext(contextFromUrl()); setNotice(null); setErrors({}); setRevision(current => current + 1); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    window.history.replaceState(window.history.state, '', contextUrl(context, locale, true));
  }, [context, locale]);
  function choose(next: Context) {
    setContext(next); setNotice(null); setErrors({});
    setRevision(current => current + 1);
    window.history.pushState(window.history.state, '', contextUrl(next, locale, true));
  }
  function change(update: (current: Form) => Form) {
    setForms(previous => ({...previous, [key]: update(previous[key] ?? initialForm)}));
    setNotice(null); setErrors({}); setRevision(current => current + 1);
  }
  function changeType(id: string, field: 'label' | 'amount', value: string) {
    change(current => ({...current, ticketTypes: current.ticketTypes.map(type => type.id === id ? {...type, [field]: value} : type)}));
  }
  function persist(draft: ClubWorkspaceDraft, reset: boolean): boolean {
    let stored = false;
    try { stored = saveClubWorkspaceDraft(window.localStorage, draft); } catch { /* Report the failed save. */ }
    setForms(previous => ({...previous, [key]: toForm(draft)}));
    setNotice(stored ? reset ? 'resetDone' : 'saved' : 'saveError');
    setRevision(current => current + 1);
    return stored;
  }
  function save(preview = false) {
    const nextErrors: Record<string, boolean> = {};
    if (!form.title.trim() || form.title.trim().length > 120) nextErrors.title = true;
    if (!form.dateLabel.trim() || form.dateLabel.trim().length > 120) nextErrors.dateLabel = true;
    const types = form.ticketTypes.map(type => {
      const amount = parseWorkspaceAmount(type.amount);
      if (!type.label.trim() || type.label.trim().length > 80) nextErrors[`label-${type.id}`] = true;
      if (amount === null || amount < -minimumBase) nextErrors[`price-${type.id}`] = true;
      return {id: type.id, label: type.label, adjustmentMinor: amount};
    });
    const draft = validateClubWorkspaceDraft({version: 1, clubId, eventId, title: form.title, dateLabel: form.dateLabel, salesState: form.salesState, ticketTypes: types}, clubId, eventId);
    if (!draft || Object.keys(nextErrors).length) {
      setErrors(nextErrors); setNotice('invalid');
      setRevision(current => current + 1);
      window.setTimeout(() => formElement.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const stored = persist(draft, false);
    if (stored && preview) {
      const query = new URLSearchParams({workspace: 'preview', club: clubId, event: eventId, lang: locale});
      window.location.assign(`/?${query}`);
    }
  }
  const badge = dirty ? t('workspace.dirty') : saved[eventId] ? t('workspace.savedBadge') : t('workspace.draft');
  const profileName = clubId === 'poznan-demo' ? 'Enea Stadion' : t('profile.neutralName');
  return <div className="workspace-shell">
    <header className="workspace-header"><a className="wordmark" href={contextUrl(context, locale, false)}><span className="brand-symbol">s<span>↗</span></span>salesbeyond<span className="brand-period">.</span></a>
      <span className="workspace-header-label"><LayoutDashboard size={17} aria-hidden="true"/>{t('workspace.demo')}</span>
      <div className="workspace-header-actions"><label><span className="sr-only">{t('languageLabel')}</span><select aria-label={t('languageLabel')} value={locale} onChange={event => setLocale(event.target.value === 'en' ? 'en' : 'pl')}><option value="pl">PL</option><option value="en">EN</option></select></label><a href={contextUrl(context, locale, false)}>{t('workspace.fan')} <ArrowUpRight size={16} aria-hidden="true"/></a></div>
    </header>
    <div className="workspace-intro"><p className="eyebrow">{t('workspace.eyebrow')}</p><h1>{t('workspace.title')}</h1><p>{t('workspace.subtitle')}</p></div>
    <p className="workspace-disclaimer"><ShieldCheck size={18} aria-hidden="true"/>{t('workspace.demoHint')}</p>
    <div className="workspace-layout">
      <aside className="workspace-sidebar"><label className="workspace-field">{t('workspace.club')}<select value={clubId} onChange={event => choose({...context, clubId: event.target.value as ClubPresentationId})}>{clubPresentationIds.map(id => <option value={id} key={id}>{id === 'poznan-demo' ? resolveClubPresentation(id).name : t('profile.neutralName')}</option>)}</select></label>
        <h2>{t('workspace.events')}</h2><nav aria-label={t('workspace.events')}>{eventCatalog.map(event => {
          const name = forms[`${clubId}:${event.id}`]?.title ?? saved[event.id]?.title ?? event.title;
          return <button type="button" className={`workspace-event ${event.id === eventId ? 'active' : ''}`} aria-current={event.id === eventId ? 'page' : undefined} onClick={() => choose({...context, eventId: event.id})} key={event.id}><CalendarDays size={18} aria-hidden="true"/><span><strong>{name || event.title}</strong><small>{forms[`${clubId}:${event.id}`]?.dateLabel ?? saved[event.id]?.dateLabel ?? event.dateLabel}</small></span></button>;
        })}</nav><p className="workspace-sidebar-note">{profileName}<br/>{t('workspace.demo')}</p>
      </aside>
      <main className="workspace-main">
        <section className="workspace-card workspace-editor" aria-labelledby="workspace-editor-title"><div className="workspace-section-heading"><h2 id="workspace-editor-title">{t('workspace.draft')}</h2><span className={dirty ? 'workspace-badge dirty' : 'workspace-badge'}>{badge}</span></div>
          <form ref={formElement} onSubmit={event => {event.preventDefault(); save();}} noValidate>
            <div className="workspace-form-grid"><label className="workspace-field">{t('workspace.name')}<input name="title" value={form.title} maxLength={121} aria-invalid={!!errors.title} aria-describedby={errors.title ? 'workspace-name-error' : undefined} onChange={event => change(current => ({...current, title: event.target.value}))}/>{errors.title && <span id="workspace-name-error" className="workspace-field-error">{t('workspace.textError', {max: 120})}</span>}</label>
              <label className="workspace-field">{t('workspace.date')}<input name="dateLabel" value={form.dateLabel} maxLength={121} aria-invalid={!!errors.dateLabel} aria-describedby={errors.dateLabel ? 'workspace-date-error' : undefined} onChange={event => change(current => ({...current, dateLabel: event.target.value}))}/>{errors.dateLabel && <span id="workspace-date-error" className="workspace-field-error">{t('workspace.textError', {max: 120})}</span>}</label>
              <label className="workspace-field">{t('workspace.sales')}<select name="salesState" value={form.salesState} onChange={event => change(current => ({...current, salesState: event.target.value as Form['salesState']}))}><option value="open">{t('workspace.open')}</option><option value="paused">{t('workspace.paused')}</option><option value="ended">{t('workspace.ended')}</option></select></label></div>
            <h3>{t('workspace.prices')}</h3><p className="workspace-muted">{t('workspace.priceHint')}</p>
            <div className="workspace-offers">{form.ticketTypes.map(type => <fieldset key={type.id}><legend>{type.id === 'standard' ? t('workspace.standard') : type.id === 'reduced' ? t('workspace.reduced') : type.id === 'child' ? t('workspace.child') : type.label}</legend><label className="workspace-field">{t('workspace.typeLabel')}<input name={`label-${type.id}`} value={type.label} maxLength={81} aria-invalid={!!errors[`label-${type.id}`]} aria-describedby={errors[`label-${type.id}`] ? `workspace-label-error-${type.id}` : undefined} onChange={event => changeType(type.id, 'label', event.target.value)}/>{errors[`label-${type.id}`] && <span id={`workspace-label-error-${type.id}`} className="workspace-field-error">{t('workspace.textError', {max: 80})}</span>}</label><label className="workspace-field">{t('workspace.adjustment')}<input name={`price-${type.id}`} inputMode="decimal" value={type.amount} aria-invalid={!!errors[`price-${type.id}`]} aria-describedby={errors[`price-${type.id}`] ? `workspace-price-error-${type.id}` : undefined} onChange={event => changeType(type.id, 'amount', event.target.value)}/>{errors[`price-${type.id}`] && <span id={`workspace-price-error-${type.id}`} className="workspace-field-error">{t('workspace.amountError')}</span>}</label></fieldset>)}</div>
            <div className="workspace-form-actions"><button className="workspace-primary" type="submit"><Save size={16} aria-hidden="true"/>{t('workspace.save')}</button><button type="button" onClick={() => save(true)}>{t('workspace.previewSave')}</button><button type="button" onClick={() => {setErrors({}); persist(fallback, true);}}>{t('workspace.reset')}</button></div>
            <div className={notice ? `workspace-notice ${notice === 'invalid' || notice === 'saveError' ? 'error' : ''}` : 'sr-only'} role={notice === 'invalid' || notice === 'saveError' ? 'alert' : 'status'} aria-atomic="true">{notice ? t(`workspace.${notice}`) : ''}</div>
          </form>
          <ClubDraftTransfer clubId={clubId} eventId={eventId} savedDraft={saved[eventId] ?? null} dirty={dirty} formRevision={revision} onApplied={draft => {
            setForms(previous => ({...previous, [key]: toForm(draft)}));
            setErrors({}); setNotice('saved'); setRevision(current => current + 1);
          }}/>
        </section>
        <section className="workspace-card workspace-inventory" aria-labelledby="workspace-inventory-title"><div className="workspace-section-heading"><h2 id="workspace-inventory-title">{t('workspace.availability')}</h2><button className="workspace-refresh" type="button" disabled={inventory.busy} onClick={() => setReadRevision(value => value + 1)}><RefreshCw size={15} aria-hidden="true"/>{t('workspace.refresh')}</button></div><p className="workspace-muted">{t('workspace.availabilityHint')}</p>
          <div className="workspace-stats">{(['total', 'available', 'other'] as const).map(metric => <div key={metric}><span>{t(`workspace.${metric}`)}</span><strong>{totals ? count(totals[metric]) : '—'}</strong></div>)}</div>
          {inventory.busy && <p role="status" className="workspace-muted">{t('workspace.loading')}</p>}
          {inventory.error && <p role="alert" className="workspace-read-error">{t('workspace.readError')}</p>}
          {!inventory.busy && !inventory.error && !totals && <p className="workspace-muted">{t('workspace.emptySections')}</p>}
          {totals && <div className="workspace-table-wrap"><table><caption className="sr-only">{t('workspace.availability')}</caption><thead><tr><th scope="col">{t('workspace.section')}</th><th scope="col">{t('workspace.total')}</th><th scope="col">{t('workspace.available')}</th><th scope="col">{t('workspace.minimumPrice')}</th></tr></thead><tbody>{inventory.data?.sections?.map(section => <tr key={section.sectionId}><th scope="row">{section.sectionId}</th><td>{count(section.total)}</td><td>{count(section.available)}</td><td>{section.minPriceMinor === null ? '—' : money(section.minPriceMinor, inventory.data!.currency)}</td></tr>)}</tbody></table></div>}
        </section>
        <p className="workspace-fan-hint">{t('workspace.fanHint')} <a href={contextUrl(context, locale, false)}>{t('workspace.fan')} ↗</a></p>
      </main>
    </div>
  </div>;
}
