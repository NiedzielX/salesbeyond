import {useEffect, useMemo, useRef} from 'react';
import {CheckCircle2} from 'lucide-react';
import {simulatedPurchaseTicket, type SimulatedPurchase} from '../domain/simulatedPurchase';
import SimulatedTicketButton from './SimulatedTicketButton';
import {useI18n} from './I18nProvider';
import './simulatedPurchase.css';

type Props = {
  receipt: SimulatedPurchase; saved: boolean; focusRevision: number;
  releasing: boolean; releaseUnresolved: boolean; onRelease: () => void; onContinue: () => void;
};

export default function SimulatedPurchasePanel({receipt, saved, focusRevision, releasing, releaseUnresolved, onRelease, onContinue}: Props) {
  const {t, locale, money} = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const ticket = useMemo(() => simulatedPurchaseTicket(receipt, locale), [receipt, locale]);
  useEffect(() => {
    if (!focusRevision) return;
    heading.current?.focus({preventScroll: true});
    heading.current?.scrollIntoView({block: 'center', behavior: 'instant'});
  }, [focusRevision]);
  if (!ticket) return null;
  return <section className="simulated-purchase" aria-labelledby="simulation-title">
    <div className="simulation-heading"><CheckCircle2 size={26} aria-hidden="true"/>
      <div><p className="eyebrow">BEYOND · DEMO</p><h2 id="simulation-title" ref={heading} tabIndex={-1}>{t('simulation.title')}</h2></div>
    </div>
    <p>{t('simulation.description')}</p>
    <p className="simulation-reference">{t('simulation.reference', {id: receipt.id.slice(0, 8).toUpperCase()})}</p>
    <strong className="simulation-total">{money(receipt.subtotalMinor, receipt.currency)}</strong>
    <div className="simulation-actions">
      <SimulatedTicketButton receipt={receipt}/>
      <button type="button" className="simulation-continue" onClick={onContinue}>{t('simulation.continue')}</button>
    </div>
    <p className="simulation-storage">{t(saved ? 'simulation.saved' : 'simulation.unsaved')}</p>
    {(releasing || releaseUnresolved) && <div className="simulation-release" role="status">
      <p>{t(releasing ? 'simulation.releasePending' : 'simulation.releaseFailed')}</p>
      {!releasing && <button type="button" onClick={onRelease}>{t('simulation.releaseRetry')}</button>}
    </div>}
  </section>;
}
