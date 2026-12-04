import {useEffect, useId, useRef, useState} from 'react';
import {Eye, ImageOff, X} from 'lucide-react';
import {intlLocale} from '../domain/format';
import type {Seat} from '../data/stadium';
import {
  COMPARISON_LIMIT, capturePresentationKey, comparisonSeatData,
  type CapturePresentation, type ComparisonCard, type InventoryObservations,
} from '../domain/seatComparison';
import {useI18n} from './I18nProvider';
import './SeatComparisonDialog.css';

type Props = {
  cards: readonly ComparisonCard[];
  resolve: (id: string) => Seat | null;
  observations: InventoryObservations;
  presentation: CapturePresentation;
  currency: string;
  ownedIds: readonly string[];
  unavailable: boolean;
  onClose: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onView: (seat: Seat) => void;
};

export default function SeatComparisonDialog({cards, resolve, observations, presentation, currency, ownedIds, unavailable, onClose, onRemove, onClear, onView}: Props) {
  const {t, money, locale} = useI18n();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [, setClock] = useState(0);
  const now = Date.now();
  const data = cards.flatMap(card => {
    const seat = resolve(card.seatId);
    return seat ? [{card, seat, reading: comparisonSeatData(card, seat, observations, now)}] : [];
  });
  const nextExpiry = Math.min(...data.map(({reading}) => reading.expiresAt ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timeout = window.setTimeout(() => setClock(clock => clock + 1), Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [nextExpiry]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    closeButton.current?.focus();
    return () => element.close();
  }, []);

  const timestamp = new Intl.DateTimeFormat(intlLocale(locale), {dateStyle: 'medium', timeStyle: 'medium'});
  const presentationKey = capturePresentationKey(presentation);
  return <dialog className="compare-dialog" ref={dialog} aria-labelledby={titleId} onCancel={event => {event.preventDefault(); onClose();}}>
    <header className="compare-dialog-header">
      <h2 id={titleId}>{t('compare.title')} <small>{data.length}/{COMPARISON_LIMIT}</small></h2>
      <button type="button" className="compare-button compare-close" ref={closeButton} onClick={onClose} aria-label={t('compare.close')}><X size={20}/></button>
    </header>
    <div className="compare-dialog-content">
    {data.length === 0 ? <p>{t('compare.empty')}</p> : <>
      <ul className="compare-grid" data-count={data.length}>
        {data.map(({card, seat, reading}) => {
          const location = {sector: seat.sectorId, row: seat.row, seat: seat.number};
          const place = t('hold.seatDetails', location);
          const capture = card.capture;
          const saved = capture?.context.presentation;
          const availability = reading.inventoryStatus === 'held' && ownedIds.includes(card.seatId) ? 'owned' : reading.inventoryStatus;
          return <li key={card.seatId} className="compare-card" data-seat-id={card.seatId}>
            <div className="compare-image">
              {capture ? <img src={capture.image} alt={t('preview.imageAlt', location)}/> : <span><ImageOff size={20}/>{t('compare.noImage')}</span>}
            </div>
            <div className="compare-card-body">
              <h3>{place}</h3>
              <p>{t(`seatKind.${seat.kind}`)}</p>
              {capture && saved && <div className="compare-capture-meta">
                <span>{t(saved.crowd ? 'compare.withCrowd' : 'compare.emptyStands')} · {t(saved.roof ? 'compare.roofShown' : 'compare.roofHidden')}</span>
                {saved.profile !== presentation.profile && <strong>{t('compare.previousProfile')}</strong>}
                {saved.profile === presentation.profile && capture.context.presentationKey !== presentationKey && <strong>{t('compare.previousScene')}</strong>}
              </div>}
              <div className="compare-price">
                <span>{t('compare.basePrice')}</span>
                <strong>{money(reading.priceMinor, currency)}</strong>
              </div>
              <div className="compare-reading">
                <span>{t(availability ? 'compare.service' : 'compare.catalog')}</span>
                {availability && <strong>{t(`compare.${availability}`)}</strong>}
                {reading.acceptedAt === null ? <span>{t('compare.neverRead')}</span> : <span>{t('compare.lastRead')} <time dateTime={new Date(reading.acceptedAt).toISOString()}>{timestamp.format(reading.acceptedAt)}</time></span>}
              </div>
              <div className="compare-card-actions">
                <button type="button" className="compare-button compare-view" onClick={() => onView(seat)}><Eye size={16}/>{t(unavailable ? 'compare.view2d' : 'compare.view3d')}</button>
                <button type="button" className="compare-button" aria-label={t('compare.removeSeat', {place})} onClick={() => {closeButton.current?.focus(); onRemove(card.seatId);}}>{t('compare.remove')}</button>
              </div>
            </div>
          </li>;
        })}
      </ul>
      <button type="button" className="compare-button compare-clear" onClick={() => {closeButton.current?.focus(); onClear();}}>{t('compare.clear')}</button>
    </>}
    </div>
  </dialog>;
}
