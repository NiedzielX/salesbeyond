import {useCallback, useEffect, useRef, useState} from 'react';
import type {Seat} from '../data/stadium.ts';
import {createSeatInventoryOverlay, type InventoryOverlayState} from '../domain/inventoryOverlay.ts';
import type {InventoryObservations} from '../domain/seatComparison.ts';
import {createSeatHoldClient,type SeatInventory} from '../integrations/seatHoldClient.ts';

const POLL_INTERVAL_MS = 15_000;
let nextRequestSequence = 0;

export type SectionInventorySnapshot = Readonly<{
  snapshot: InventoryOverlayState;
  loading: boolean;
  error: boolean;
  updatedAt: number | null;
  eventStatus:SeatInventory['status']|null;
  refresh: () => void;
  observations: InventoryObservations;
}>;

const emptySnapshot = (eventId:string): InventoryOverlayState => Object.freeze({
  eventId,
  version: 0,
  bySection: Object.freeze({}),
  countsBySection: Object.freeze({}),
});

/** Fetches and overlays live inventory for the currently selected section only. */
export function useSectionInventory(
  stableSeats: readonly Seat[],
  enabled: boolean,
  sectorId: string | null,
  ownedHoldIds: readonly string[],
  refreshKey: string,
  createClient: typeof createSeatHoldClient = createSeatHoldClient,
  eventId = 'enea-demo',
): SectionInventorySnapshot {
  const seatsRef = useRef(stableSeats);
  const ownedIdsRef = useRef(ownedHoldIds);
  seatsRef.current = stableSeats;
  ownedIdsRef.current = ownedHoldIds;

  const [snapshot, setSnapshot] = useState<InventoryOverlayState>(()=>emptySnapshot(eventId));
  const [observations, setObservations] = useState<InventoryObservations>(() => ({eventId, bySection: {}}));
  const acceptedVersion = useRef({eventId, version: 0});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [eventStatus,setEventStatus]=useState<SeatInventory['status']|null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const requestRef = useRef<(() => void) | null>(null);
  const previousRefreshKey = useRef(refreshKey);

  const refresh = useCallback(() => requestRef.current?.(), []);

  useEffect(() => {
    if (!enabled || !sectorId) {
      requestRef.current = null;
      setSnapshot(emptySnapshot(eventId));
      setLoading(false);
      setError(false);
      setUpdatedAt(null);
      if (!enabled) {
        setEventStatus(null);
        setObservations({eventId, bySection: {}});
        acceptedVersion.current = {eventId, version: 0};
      }
      return;
    }

    let disposed = false;
    let fetching = false;
    let manualRefreshQueued = false;
    const client = createClient();
    const overlay = createSeatInventoryOverlay(seatsRef.current, eventId);

    setSnapshot(overlay.snapshot());
    setLoading(true);
    setError(false);
    setUpdatedAt(null);

    const fetchSection = async (): Promise<void> => {
      if (disposed) return;
      if (fetching) {
        manualRefreshQueued = true;
        return;
      }
      fetching = true;
      setLoading(true);
      try {
        do {
          manualRefreshQueued = false;
          const requestSequence = ++nextRequestSequence;
          const inventory = await client.inventory(eventId, sectorId);
          if (disposed) return;
          if (manualRefreshQueued) continue;
          const previousVersion = acceptedVersion.current.eventId === eventId ? acceptedVersion.current.version : 0;
          if (inventory.version < previousVersion || inventory.seats?.[0]?.sectionId !== sectorId) throw new Error('Unexpected section inventory');
          const accepted = overlay.apply(inventory, {requestSequence, ownedHoldIds: ownedIdsRef.current});
          const acceptedAt = Date.now();
          acceptedVersion.current = {eventId, version: accepted.version};
          setSnapshot(accepted);
          setObservations(previous => {
            const sections = previous.eventId === eventId ? previous.bySection : {};
            const bySection = accepted.version > previousVersion
              ? Object.fromEntries(Object.entries(sections).map(([id, entry]) => [id, {acceptedAt: entry.acceptedAt, failed: entry.failed}]))
              : {...sections};
            bySection[sectorId] = {acceptedAt, failed: false, seats: accepted.bySection[sectorId]};
            return {eventId, bySection};
          });
          setError(false);
          setUpdatedAt(acceptedAt);setEventStatus(inventory.status);
        } while (!disposed && manualRefreshQueued);
      } catch {
        if (!disposed) {
          setError(true);
          setObservations(previous => {
            const sections = previous.eventId === eventId ? previous.bySection : {};
            return {eventId, bySection: {...sections, [sectorId]: {...sections[sectorId], acceptedAt: sections[sectorId]?.acceptedAt ?? null, failed: true}}};
          });
        }
      } finally {
        fetching = false;
        if (!disposed) {setLoading(false);if(manualRefreshQueued)void fetchSection();}
      }
    };

    requestRef.current = () => {
      if (fetching) manualRefreshQueued = true;
      else void fetchSection();
    };
    void fetchSection();

    return () => {
      disposed = true;
      manualRefreshQueued = false;
      if (requestRef.current) requestRef.current = null;
    };
  }, [enabled, eventId, sectorId, createClient]);

  useEffect(() => {
    if (previousRefreshKey.current === refreshKey) return;
    previousRefreshKey.current = refreshKey;
    if (enabled && sectorId) refresh();
  }, [enabled, sectorId, refreshKey, refresh]);

  useEffect(() => {
    if (!enabled || !sectorId) return;
    const poll = () => {
      if (document.visibilityState !== 'hidden') refresh();
    };
    const onFocus = () => refresh();
    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, sectorId, refresh]);

  return {snapshot, loading, error, updatedAt, eventStatus, refresh, observations};
}
