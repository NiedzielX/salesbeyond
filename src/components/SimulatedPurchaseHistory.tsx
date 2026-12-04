import {History, ChevronDown} from 'lucide-react';
import type {LibraryReceipt} from '../domain/demoTicketLibrary';
import {demoEventTitle} from '../domain/ticketFulfillment';
import SimulatedTicketButton from './SimulatedTicketButton';
import {useI18n} from './I18nProvider';
import './simulatedPurchaseHistory.css';

type Props = {receipts: readonly LibraryReceipt[]; saved: boolean};

export default function SimulatedPurchaseHistory({receipts, saved}: Props) {
  const {t, locale, money, count} = useI18n();
  const dates = new Intl.DateTimeFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', {dateStyle: 'medium', timeStyle: 'short'});
  return <details className="demo-library">
    <summary><History size={18} aria-hidden="true"/><span>{t('library.title')} <b>{count(receipts.length)}</b></span><ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="demo-library-content">
      <p className="demo-library-hint">{t('library.hint')}</p>
      {!saved && <p className="demo-library-warning" role="status">{t('simulation.unsaved')}</p>}
      {receipts.length ? <ol className="demo-library-list">{receipts.map(({key, eventTitle, receipt}) => <li key={key}>
        <div className="demo-library-description">
          <h3>{demoEventTitle(receipt.eventId, locale) ?? eventTitle}</h3>
          <span>{t('simulation.reference', {id: receipt.id.slice(0, 8).toUpperCase()})}</span>
          <time dateTime={receipt.createdAt}>{dates.format(new Date(receipt.createdAt))}</time>
          <span>{t('library.items', {count: receipt.items.length})}</span>
        </div>
        <div className="demo-library-ticket"><strong>{money(receipt.subtotalMinor, receipt.currency)}</strong><SimulatedTicketButton receipt={receipt}/></div>
      </li>)}</ol> : <p className="demo-library-empty">{t('library.empty')}</p>}
    </div>
  </details>;
}
