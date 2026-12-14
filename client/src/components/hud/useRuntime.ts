import { useEffect, useState } from 'react';
import type { ZoneId } from '@shared/world';
import { runtime } from '@/game/runtime';

export interface RuntimeSnapshot {
  zone: ZoneId;
  nearNpc: string | null;
  nearChest: string | null;
  nearDoor: string | null;
  waypointLabel: string | null;
}

/** Polls the canvas loop's shared state a few times a second; only re-renders when something changed. */
export function useRuntime(intervalMs = 200): RuntimeSnapshot {
  const read = (): RuntimeSnapshot => ({
    zone: runtime.zone, nearNpc: runtime.nearNpc, nearChest: runtime.nearChest, nearDoor: runtime.nearDoor,
    waypointLabel: runtime.waypoint?.label ?? null,
  });
  const [snap, setSnap] = useState<RuntimeSnapshot>(read);
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = read();
      setSnap(prev => (prev.zone === next.zone && prev.nearNpc === next.nearNpc
        && prev.nearChest === next.nearChest && prev.nearDoor === next.nearDoor && prev.waypointLabel === next.waypointLabel ? prev : next));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return snap;
}
