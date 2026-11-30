export interface GridLayoutSlot {
  id: string;
  isBreak?: boolean;
  isLunch?: boolean;
}

export interface GridLayoutSession {
  day: string;
  timeSlotId: string;
  type: string;
  durationPeriods?: number;
}

/** Return a vertical span only when every parallel session is the same lab block. */
export function getGridCellRowSpan(
  sessions: readonly GridLayoutSession[],
  day: string,
  timeSlotId: string,
  slots: readonly GridLayoutSlot[],
): number {
  const cellSessions = sessions.filter((session) => session.day === day && session.timeSlotId === timeSlotId);
  if (!cellSessions.length || cellSessions.some((session) => session.type !== 'Lab')) return 1;

  const spans = new Set(cellSessions.map((session) => Math.max(1, Number(session.durationPeriods) || 1)));
  if (spans.size !== 1) return 1;
  const span = spans.values().next().value as number;
  if (span < 2) return 1;

  const startIndex = slots.findIndex((slot) => slot.id === timeSlotId);
  if (startIndex < 0 || startIndex + span > slots.length) return 1;
  const occupiedSlots = slots.slice(startIndex, startIndex + span);
  if (occupiedSlots.some((slot) => slot.isBreak || slot.isLunch || /break|lunch/i.test(slot.id))) return 1;
  return span;
}

/** A lab continuation row is covered only when its starting cell is safely row-spanned. */
export function isGridCellCoveredByLab(
  sessions: readonly GridLayoutSession[],
  day: string,
  timeSlotId: string,
  slots: readonly GridLayoutSlot[],
): boolean {
  const currentIndex = slots.findIndex((slot) => slot.id === timeSlotId);
  if (currentIndex < 0) return false;

  return sessions.some((session) => {
    if (session.day !== day || session.type !== 'Lab') return false;
    const startIndex = slots.findIndex((slot) => slot.id === session.timeSlotId);
    if (startIndex < 0 || startIndex >= currentIndex) return false;
    const rowSpan = getGridCellRowSpan(sessions, day, session.timeSlotId, slots);
    return rowSpan > currentIndex - startIndex;
  });
}

export interface BlockRowSession extends GridLayoutSession {
  courseId?: string;
  sectionId?: string;
  subSectionId?: string;
  facultyId?: string;
}

const slotNumber = (timeSlotId: string): number | null => {
  const m = /(\d+)$/.exec(String(timeSlotId ?? ''));
  return m ? Number(m[1]) : null;
};

/**
 * The scheduling engine stores a multi-period lab as one row per period, every row carrying the
 * block length. The grid expects one row per block (the starting period), so continuation rows of
 * such a block are dropped here; rows already stored one-per-block pass through unchanged.
 */
export function collapseExpandedBlocks<T extends BlockRowSession>(sessions: readonly T[]): T[] {
  const key = (s: T) => `${s.courseId}|${s.sectionId}|${s.subSectionId ?? ''}|${s.facultyId}|${s.day}|${s.type}|${Math.max(1, Number(s.durationPeriods) || 1)}`;
  const groups = new Map<string, { s: T; p: number }[]>();
  for (const s of sessions) {
    const dur = Math.max(1, Number(s.durationPeriods) || 1);
    const p = slotNumber(s.timeSlotId);
    if (dur < 2 || p === null) continue;
    const k = key(s);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push({ s, p });
  }
  const drop = new Set<T>();
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    rows.sort((a, b) => a.p - b.p);
    const dur = Math.max(1, Number(rows[0].s.durationPeriods) || 1);
    let runStart = 0;
    for (let i = 1; i <= rows.length; i++) {
      if (i < rows.length && rows[i].p === rows[i - 1].p + 1) continue;
      // rows[runStart..i-1] are consecutive periods; keep the first row of each block of `dur`.
      if (i - runStart > 1) {
        for (let j = runStart; j < i; j++) if ((j - runStart) % dur !== 0) drop.add(rows[j].s);
      }
      runStart = i;
    }
  }
  return drop.size ? sessions.filter((s) => !drop.has(s)) : [...sessions];
}
