import type { DiffFile } from '../lib/diff.ts';
import type { ReviewResult } from '../lib/review.ts';

export type ReviewResponse = { files: DiffFile[]; result: ReviewResult };
export type Decision = 'accept' | 'reject' | 'enforce';
/** One line in the Live Trace tab: something memory did during this session. */
export type TraceEntry = { id: number; at: number; kind: 'recall' | 'hide' | 'flag' | 'retain' | 'warn'; text: string; detail?: string };
