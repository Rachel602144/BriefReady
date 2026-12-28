import { z } from 'zod';

/**
 * Everything a person adds on top of a review. It is kept apart from the review,
 * so the client's original words and the first reading never change.
 */
export const BRIEF_SECTIONS = ['deliverables', 'features', 'constraints', 'dates', 'responsibilities', 'not_included'] as const;
export type BriefSectionId = (typeof BRIEF_SECTIONS)[number];

const shortText = z.string().max(1000);

export const changesSchema = z.object({
  title: z.string().max(160).nullable(),
  /** The client's answers, by question id. */
  answers: z.record(z.string().max(80), shortText),
  /** Labels the person corrected, by point id. */
  corrections: z.record(z.string().max(80), z.enum(['confirmed', 'unclear', 'removed'])),
  /** Lines the person rewrote, by line id. */
  edits: z.record(z.string().max(80), shortText),
  removedLines: z.array(z.string().max(80)).max(200),
  addedLines: z.array(z.object({ id: z.string().max(80), section: z.enum(BRIEF_SECTIONS), text: shortText })).max(100),
  tickedItems: z.array(z.string().max(80)).max(300),
});
export type BriefChanges = z.infer<typeof changesSchema>;

export const NO_CHANGES: BriefChanges = { title: null, answers: {}, corrections: {}, edits: {}, removedLines: [], addedLines: [], tickedItems: [] };
