import type { ClassSession, Faculty } from '../types';

export function facultyTeachingCap(faculty: Faculty): number {
  if (faculty.designation === 'Assistant Professor') return 16;
  if (faculty.designation === 'Professor' || faculty.designation === 'Associate Professor') return 14;
  // Visiting appointments retain their explicit contract value because no shared cap is specified.
  return faculty.maxDirectTeachingHours || faculty.weeklyHoursLimit || 40;
}

const periodIndex = (timeSlotId: string): number | null => {
  const m = /(\d+)$/.exec(String(timeSlotId ?? ''));
  return m ? Number(m[1]) : null;
};

/**
 * Counts the teaching periods of one faculty member.
 *
 * Multi-period blocks (labs) reach this function in two shapes:
 *  - one row per block with durationPeriods = block length (imported dataset), and
 *  - one row per period, every row carrying durationPeriods = block length (engine output).
 * Summing durationPeriods over the second shape double-counts every lab period, which made
 * correctly scheduled faculty look overloaded. A row with a sibling of the same block in an
 * adjacent period is therefore counted as one period; a standalone row counts its full duration.
 * Combined lectures shared by several sections are counted once.
 */
export function facultyTeachingPeriods(sessions: ClassSession[], facultyId: string): number {
  const mine = sessions.filter((s) => s.facultyId === facultyId && s.status !== 'Cancelled');
  const blockKey = (s: ClassSession) =>
    `${s.courseId}|${s.sectionId}|${s.subSectionId ?? ''}|${s.day}|${s.type}|${Math.max(1, Number(s.durationPeriods) || 1)}`;
  const periodsByBlock = new Map<string, Set<number>>();
  for (const s of mine) {
    const p = periodIndex(s.timeSlotId);
    if (p === null) continue;
    const k = blockKey(s);
    if (!periodsByBlock.has(k)) periodsByBlock.set(k, new Set());
    periodsByBlock.get(k)!.add(p);
  }

  const countedCombinedLectures = new Set<string>();
  return mine.reduce((total, session) => {
    const duration = Math.max(1, Number(session.durationPeriods) || 1);
    if (session.type === 'Lecture') {
      const combinedKey = `${session.courseId}:${session.day}:${session.timeSlotId}:${duration}`;
      if (countedCombinedLectures.has(combinedKey)) return total;
      countedCombinedLectures.add(combinedKey);
    }
    if (duration > 1) {
      const p = periodIndex(session.timeSlotId);
      const siblings = p === null ? undefined : periodsByBlock.get(blockKey(session));
      const expanded = !!siblings && p !== null && (siblings.has(p - 1) || siblings.has(p + 1));
      if (expanded) return total + 1;
    }
    return total + duration;
  }, 0);
}

/**
 * Total scheduled teaching periods of a timetable, counting each period of a multi-period block
 * once whether the block is stored as one row or as one row per period.
 */
export function countScheduledPeriods(sessions: ClassSession[]): number {
  const active = sessions.filter((s) => s.status !== 'Cancelled');
  const blockKey = (s: ClassSession) =>
    `${s.courseId}|${s.sectionId}|${s.subSectionId ?? ''}|${s.facultyId}|${s.day}|${s.type}|${Math.max(1, Number(s.durationPeriods) || 1)}`;
  const periodsByBlock = new Map<string, Set<number>>();
  for (const s of active) {
    const p = periodIndex(s.timeSlotId);
    if (p === null) continue;
    const k = blockKey(s);
    if (!periodsByBlock.has(k)) periodsByBlock.set(k, new Set());
    periodsByBlock.get(k)!.add(p);
  }
  return active.reduce((total, s) => {
    const duration = Math.max(1, Number(s.durationPeriods) || 1);
    if (duration === 1) return total + 1;
    const p = periodIndex(s.timeSlotId);
    const siblings = p === null ? undefined : periodsByBlock.get(blockKey(s));
    const expanded = !!siblings && p !== null && (siblings.has(p - 1) || siblings.has(p + 1));
    return total + (expanded ? 1 : duration);
  }, 0);
}
