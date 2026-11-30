// White-box (basis-path) and black-box (equivalence partitioning / boundary value) cases
// documented in Appendix E of the project report. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contiguousRunLength } from '../src/lib/optimizationEngine';
import { computeMakeupPriority } from '../src/lib/recoveryEngine';

// Minimal problem: slot index i is period i+1 on Monday, except index 20 which is on Tuesday.
const problem = { slots: Array.from({ length: 30 }, (_, i) => ({ slotIdx: i, day: i === 20 ? 'Tuesday' : 'Monday' })) } as any;
const at = (...idx: number[]) => idx.map((slotIdx) => ({ slotIdx, roomIdx: 0 }));

// ---------------------------------------------------------------------------
// White box: contiguousRunLength, cyclomatic complexity V(G) = 7, seven basis paths.
// ---------------------------------------------------------------------------
test('WB-1 block length 1 returns 1 immediately (D1 true)', () => {
  assert.equal(contiguousRunLength(at(3), 3, 'Monday', problem, 1), 1);
});
test('WB-2 isolated period: both loops skipped, run 1 <= block (D2, D3 false; D4 true)', () => {
  assert.equal(contiguousRunLength(at(3), 3, 'Monday', problem, 2), 1);
});
test('WB-3 second period of a block: left loop runs once (D2 true once)', () => {
  assert.equal(contiguousRunLength(at(3, 4), 4, 'Monday', problem, 2), 2);
});
test('WB-4 first period of a block: right loop runs once (D3 true once)', () => {
  assert.equal(contiguousRunLength(at(3, 4), 3, 'Monday', problem, 2), 2);
});
test('WB-5 run longer than block, no tail (D4 false, D5 false)', () => {
  assert.equal(contiguousRunLength(at(3, 4, 5, 6), 5, 'Monday', problem, 2), 2);
});
test('WB-6 run of 3 with block 2: row in the tail (D5 true, D6 true)', () => {
  assert.equal(contiguousRunLength(at(3, 4, 5), 5, 'Monday', problem, 2), 1);
});
test('WB-7 run of 3 with block 2: row before the tail (D5 true, D6 false)', () => {
  assert.equal(contiguousRunLength(at(3, 4, 5), 3, 'Monday', problem, 2), 2);
});
test('WB-8 periods on another day are not part of the run', () => {
  assert.equal(contiguousRunLength(at(19, 20), 19, 'Monday', problem, 2), 1);
});

// ---------------------------------------------------------------------------
// Black box: computeMakeupPriority(credits, backlog) = min(100, 50 + 5c + 15b), b >= 1.
// Partitions: credits invalid/0/valid; backlog <=0 (treated as 1) / 1 / large (cap).
// ---------------------------------------------------------------------------
test('BB-1 minimum valid input (0 credits, backlog 1) gives 65', () => {
  assert.equal(computeMakeupPriority(0, 1), 65);
});
test('BB-2 missing credits treated as 0', () => {
  assert.equal(computeMakeupPriority(undefined, 1), 65);
});
test('BB-3 backlog 0 or negative is clamped to 1', () => {
  assert.equal(computeMakeupPriority(4, 0), computeMakeupPriority(4, 1));
  assert.equal(computeMakeupPriority(4, -3), 85);
});
test('BB-4 typical 4-credit course, first cancellation gives 85', () => {
  assert.equal(computeMakeupPriority(4, 1), 85);
});
test('BB-5 boundary: just below the cap (3 credits, backlog 2) gives 95', () => {
  assert.equal(computeMakeupPriority(3, 2), 95);
});
test('BB-6 boundary: exactly at the cap (4 credits, backlog 2) gives 100', () => {
  assert.equal(computeMakeupPriority(4, 2), 100);
});
test('BB-7 above the cap is clamped to 100', () => {
  assert.equal(computeMakeupPriority(6, 9), 100);
});
