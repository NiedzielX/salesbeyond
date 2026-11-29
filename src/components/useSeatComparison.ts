import {useEffect, useReducer, useRef, useState} from 'react';
import type {Seat} from '../data/stadium';
import {comparisonReducer, COMPARISON_LIMIT, type ComparisonAction, type ComparisonCard, type ComparisonState, type SeatCapture} from '../domain/seatComparison';
import {prepareComparisonImage} from './seatPreview';

export function useSeatComparison(eventId: string, resolve: (id: string) => Seat | null) {
  const [state, dispatch] = useReducer(
    (current: ComparisonState, action: ComparisonAction) => comparisonReducer(current, action, resolve),
    {eventId, cards: [], notice: null},
  );
  const pending = useRef<{request: AbortController; card: ComparisonCard} | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => () => pending.current?.request.abort(), []);

  function saveImage(card: ComparisonCard, source: SeatCapture, refresh: boolean) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = {request, card};
    setSaving(true);
    void prepareComparisonImage(source.image, request.signal).then(image => {
      if (request.signal.aborted) return;
      dispatch({type: 'image', card, capture: image ? {context: source.context, image} : null, refresh});
    }).finally(() => {
      if (pending.current?.request !== request) return;
      pending.current = null;
      if (!request.signal.aborted) setSaving(false);
    });
  }

  function cancelImage(seatId?: string) {
    const operation = pending.current;
    if (!operation || seatId !== undefined && operation.card.seatId !== seatId) return;
    operation.request.abort();
    pending.current = null;
    setSaving(false);
  }

  function add(seatId: string, source: SeatCapture | null) {
    const card = {eventId, seatId, capture: null};
    dispatch({type: 'add', card});
    if (source && resolve(seatId) && state.cards.length < COMPARISON_LIMIT && !state.cards.some(item => item.seatId === seatId)) {
      saveImage(card, source, false);
    }
  }

  return {
    ...state,
    saving,
    add,
    refresh: (card: ComparisonCard, source: SeatCapture) => saveImage(card, source, true),
    remove: (seatId: string) => {cancelImage(seatId); dispatch({type: 'remove', seatId});},
    clear: () => {cancelImage(); dispatch({type: 'clear'});},
  };
}
