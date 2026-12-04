import {useEffect, useMemo, useState} from 'react';
import {createSeatHoldClient, type SeatInventory} from '../integrations/seatHoldClient';

export function useWorkspaceInventory(eventId: string, revision: number) {
  const client = useMemo(() => createSeatHoldClient(), []);
  const [snapshot, setSnapshot] = useState<{eventId: string; revision: number; data: SeatInventory | null; error: boolean; busy: boolean} | null>(null);
  useEffect(() => {
    let active = true;
    setSnapshot({eventId, revision, data: null, error: false, busy: true});
    void client.inventory(eventId).then(data => {
      if (active) setSnapshot({eventId, revision, data, error: false, busy: false});
    }).catch(() => {
      if (active) setSnapshot({eventId, revision, data: null, error: true, busy: false});
    });
    return () => { active = false; };
  }, [client, eventId, revision]);
  return snapshot?.eventId === eventId && snapshot.revision === revision
    ? snapshot : {eventId, revision, data: null, error: false, busy: true};
}
