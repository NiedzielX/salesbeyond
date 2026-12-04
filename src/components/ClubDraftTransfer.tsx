import {useEffect, useRef, useState} from 'react';
import {formatWorkspaceAmount, readClubWorkspaceDraft, saveClubWorkspaceDraft, type ClubWorkspaceDraft} from '../domain/clubWorkspaceDraft';
import {decodeClubDraftTransfer, encodeClubDraftTransfer, MAX_DRAFT_FILE_BYTES} from '../domain/clubDraftTransfer';
import {useI18n} from './I18nProvider';
import './clubDraftTransfer.css';

type Context = {clubId: string; eventId: string};
type Summary = {draft: ClubWorkspaceDraft; formRevision: number; contextKey: string; fileGeneration: number};

type Props = Context & {
  savedDraft: ClubWorkspaceDraft | null;
  dirty: boolean;
  formRevision: number;
  onApplied: (draft: ClubWorkspaceDraft) => void;
};

export default function ClubDraftTransfer({clubId, eventId, savedDraft, dirty, formRevision, onApplied}: Props) {
  const {t} = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const generation = useRef(0);
  const contextKey = `${clubId}:${eventId}`;
  const currentSnapshot = useRef({contextKey, formRevision});
  currentSnapshot.current = {contextKey, formRevision};
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'invalid' | 'tooLarge' | 'stale' | 'saveError' | 'exportError' | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; };
  }, []);
  useEffect(() => {
    generation.current += 1;
    setSummary(null);
    setBusy(false);
    setNotice(null);
  }, [contextKey, formRevision]);

  function exportDraft() {
    if (!savedDraft || dirty) return;
    let activeDraft: ClubWorkspaceDraft | null = null;
    try { activeDraft = readClubWorkspaceDraft(window.localStorage, clubId, eventId); } catch { setNotice('exportError'); return; }
    const encoded = activeDraft ? encodeClubDraftTransfer(activeDraft, clubId, eventId) : null;
    if (!encoded) { setNotice('exportError'); return; }
    const url = URL.createObjectURL(new Blob([encoded.json], {type: 'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = encoded.filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function readFile(file: File | undefined) {
    const request = ++generation.current;
    setSummary(null);
    setNotice(null);
    if (!file) { setBusy(false); return; }
    if (file.size > MAX_DRAFT_FILE_BYTES) {
      setBusy(false); setNotice('tooLarge');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    const requestedContext = contextKey;
    const requestedRevision = formRevision;
    setBusy(true);
    try {
      const raw = await file.text();
      if (!mounted.current || generation.current !== request) return;
      const draft = decodeClubDraftTransfer(raw, clubId, eventId);
      if (!draft) { setNotice('invalid'); return; }
      if (currentSnapshot.current.contextKey !== requestedContext || currentSnapshot.current.formRevision !== requestedRevision) { setNotice('stale'); return; }
      setSummary({draft, formRevision: requestedRevision, contextKey: requestedContext, fileGeneration: request});
    } catch {
      if (mounted.current && generation.current === request) setNotice('invalid');
    } finally {
      if (mounted.current && generation.current === request) setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function cancel() {
    generation.current += 1;
    setSummary(null); setBusy(false); setNotice(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function apply() {
    if (!summary) return;
    if (summary.contextKey !== contextKey || summary.formRevision !== formRevision || summary.fileGeneration !== generation.current) {
      setSummary(null); setNotice('stale'); return;
    }
    let stored = false;
    try {
      // Save helper validates and confirms the value by reading it back from localStorage.
      stored = saveTransferredDraft(summary.draft);
    } catch { stored = false; }
    if (!stored) { setNotice('saveError'); return; }
    onApplied(summary.draft);
    setSummary(null); setNotice(null);
  }

  function saveTransferredDraft(draft: ClubWorkspaceDraft): boolean {
    // Kept as a small wrapper to keep the only storage access in this explicit apply path.
    return saveClubWorkspaceDraft(window.localStorage, draft);
  }

  return <section className="draft-transfer" aria-labelledby="draft-transfer-title">
    <h3 id="draft-transfer-title">{t('draftTransfer.heading')}</h3>
    <div className="draft-transfer-actions">
      <button className="draft-transfer-export" type="button" disabled={!savedDraft || dirty} onClick={exportDraft}>{t('draftTransfer.export')}</button>
      <label className="draft-transfer-file-label" htmlFor="draft-transfer-file">{t('draftTransfer.importLabel')}</label>
      <input ref={inputRef} className="draft-transfer-file" id="draft-transfer-file" type="file" accept=".json,application/json" onChange={event => void readFile(event.currentTarget.files?.[0])} />
    </div>
    {!savedDraft || dirty ? <p className="draft-transfer-muted">{t('draftTransfer.exportBlocked')}</p> : null}
    {busy && <p role="status" className="draft-transfer-notice">{t('draftTransfer.reading')}</p>}
    {notice && <p className="draft-transfer-notice error" role="alert">{t(`draftTransfer.${notice}`)}</p>}
    {summary && <div className="draft-transfer-summary" aria-labelledby="draft-transfer-summary-title">
      <h4 id="draft-transfer-summary-title">{t('draftTransfer.summary')}</h4>
      <dl><dt>{t('draftTransfer.name')}</dt><dd>{summary.draft.title}</dd><dt>{t('draftTransfer.date')}</dt><dd>{summary.draft.dateLabel}</dd><dt>{t('draftTransfer.sales')}</dt><dd>{t(`draftTransfer.${summary.draft.salesState}`)}</dd></dl>
      <h5>{t('draftTransfer.offers')}</h5>
      <ul>{summary.draft.ticketTypes.map(type => <li key={type.id}><strong>{type.label}</strong><span>{formatWorkspaceAmount(type.adjustmentMinor)} PLN</span></li>)}</ul>
      <p className="draft-transfer-notice">{t('draftTransfer.replaceWarning')}</p>
      <div className="draft-transfer-actions"><button className="draft-transfer-apply" type="button" onClick={apply}>{t('draftTransfer.apply')}</button><button className="draft-transfer-cancel" type="button" onClick={cancel}>{t('draftTransfer.cancel')}</button></div>
    </div>}
  </section>;
}
