import { SLIPS, type Slip } from '@/lib/review/example';

/** The five steps, counted from 0: reading, proof, labels, gaps, and up again to the finished brief. */
export const PROOF = 1;
export const LABELS = 2;
export const GAPS = 3;
export const BRIEF = 4;

/** The part of the screen the slips move in, in pixels. The client's message stands at the top of it, down to `messageBottom`. */
export interface Table { width: number; height: number; messageBottom: number }
export interface Place { x: number; y: number; z: number; turn: number; tilt: number; roll: number; size: number; isShown: boolean }

const GAP = 10;
const HEADING = 38;
/** A row on a phone, where only the names are shown. */
const TALLEST_ROW = 44;
const LOWEST_ROW = 33;
const TALLEST = 100;
/** Room for the lines between the message and the first slips. */
const LINE_ROOM = 52;
const FIRST = SLIPS.filter((slip) => slip.foundBy === 'ai');
const COLUMN = { confirmed: 0, unclear: 1, missing: 2, blocked: 0 };

/** Column and row of the first seven slips. The parts of a row keep it from looking like a table. No line to a real quote passes behind a lie. */
const LOOSE_WIDE = [[0, 0.1], [1, 0], [2, 0.18], [0, 1.2], [1, 1.06], [2, 1.3], [1, 2.12]] as const;
const LOOSE_NARROW = [[0, 0], [1, 0.14], [1, 1.16], [0, 2.04], [0, 1.02], [1, 2.18], [0, 3.06]] as const;

export const isNarrow = (table: Table) => table.width < 620;

const countOf = (status: Slip['status']) => SLIPS.filter((slip) => slip.status === status).length;
/** On a phone "Unclear" and "Missing" share a column, so that one decides how high a row can be. */
function phoneRow(table: Table) {
  const room = table.height - table.messageBottom - GAP * 2 - HEADING * 2;
  return Math.max(LOWEST_ROW, Math.min(TALLEST_ROW, room / (countOf('unclear') + countOf('missing'))));
}

export function slipSize(table: Table, step: number) {
  const width = isNarrow(table) ? table.width / 2 - GAP / 2 : Math.min(310, table.width / 3 - GAP);
  if (isNarrow(table) && step >= LABELS) return { width, height: phoneRow(table) - 5 };
  const room = (table.height - table.messageBottom - GAP * 2 - HEADING) / 4 - GAP * 1.2;
  return { width, height: Math.max(58, Math.min(isNarrow(table) ? 68 : TALLEST, room)) };
}

/** Where a heading like "Confirmed" stands. On a phone "Missing" goes under "Unclear". */
export function headingPlace(status: 'confirmed' | 'unclear' | 'missing', table: Table) {
  const { width } = slipSize(table, LABELS);
  const top = table.messageBottom + (isNarrow(table) ? GAP * 1.4 : GAP * 2);
  if (!isNarrow(table)) return { x: COLUMN[status] * ((table.width - width) / 2), y: top };
  return status === 'confirmed' ? { x: 0, y: top } : { x: width + GAP, y: status === 'unclear' ? top : top + HEADING + countOf('unclear') * phoneRow(table) };
}

/** Where a slip is during a step: its middle in pixels, and how it hangs in the water. */
export function slipPlace(slip: Slip, step: number, table: Table, isOpen: boolean): Place {
  const { width, height } = slipSize(table, step);
  const flat: Place = { x: table.width / 2, y: table.messageBottom - 40, z: 0, turn: 0, tilt: 0, roll: 0, size: 1, isShown: true };
  const hidden: Place = { ...flat, size: 0.35, isShown: false };
  if (!isOpen) return hidden;
  if (step >= BRIEF) return { ...flat, x: table.width * (isNarrow(table) ? 0.5 : 0.62), y: table.height * 0.66, z: -300, size: 0.2, roll: 20, isShown: false };

  if (step < LABELS) {
    const start = table.messageBottom + (isNarrow(table) ? GAP * 2 : LINE_ROOM);
    const at = FIRST.indexOf(slip);
    // The rules' slips wait inside the message. The empty ones wait at the side.
    if (at < 0) return slip.foundBy === 'rules' ? hidden : { ...hidden, x: table.width * 1.2, y: table.height * 0.7, turn: -60 };
    const [column, row] = (isNarrow(table) ? LOOSE_NARROW : LOOSE_WIDE)[at]!;
    const columns = isNarrow(table) ? 2 : 3;
    const pitch = Math.min(height + (isNarrow(table) ? 6 : 52), (table.height - start - height * 1.4) / (isNarrow(table) ? 3.06 : 2.12));
    const loose = {
      ...flat, x: width / 2 + (column / (columns - 1)) * (table.width - width), y: start + height / 2 + row * pitch,
      turn: isNarrow(table) ? 0 : (1 - column) * 13, roll: (((at * 5) % 7) - 3) * (isNarrow(table) ? 0.5 : 1), z: isNarrow(table) ? 0 : ((at * 3) % 4) * 14,
    };
    if (step === PROOF && slip.status === 'blocked') return { ...loose, y: loose.y + height * (isNarrow(table) ? 0.12 : 0.34), tilt: 14, roll: (loose.roll > 0 ? 6 : -6) * (isNarrow(table) ? 0.6 : 1) };
    return loose;
  }

  // What was blocked is on its way to the bottom.
  if (slip.status === 'blocked') return { ...flat, x: table.width * 0.5 + (FIRST.indexOf(slip) - 3) * 60, y: table.height + 420, tilt: 70, roll: 50, size: 0.7, isShown: false };
  if (slip.status === 'missing' && step < GAPS) return { ...hidden, x: table.width * 1.2, y: table.height * 0.7, turn: -60 };
  const heading = headingPlace(slip.status, table);
  const row = SLIPS.filter((other) => other.status === slip.status).indexOf(slip);
  return { ...flat, x: heading.x + width / 2, y: heading.y + HEADING + height / 2 + row * (isNarrow(table) ? phoneRow(table) : height + GAP * 1.2), turn: isNarrow(table) ? 0 : (1 - COLUMN[slip.status]) * 7 };
}

/** A line from the words in the message to the slip they hold up. */
export function threadPath(from: { x: number; y: number }, to: Place, slipHeight: number) {
  const end = to.y - slipHeight / 2 + 6;
  const bend = Math.max(24, (end - from.y) * 0.5);
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}C${from.x.toFixed(1)} ${(from.y + bend).toFixed(1)} ${to.x.toFixed(1)} ${(end - bend).toFixed(1)} ${to.x.toFixed(1)} ${end.toFixed(1)}`;
}
