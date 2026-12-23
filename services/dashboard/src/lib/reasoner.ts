/** Wording for the reasoner demo, kept out of the component so the suite can test it. */

export interface ReasonerStatus {
  state: 'not_downloaded' | 'downloading' | 'ready' | 'failed';
  received_bytes: number;
  total_bytes: number;
  error: string | null;
}

export function downloadLabel(status: Pick<ReasonerStatus, 'received_bytes' | 'total_bytes'>): string {
  const megabytes = (bytes: number) => Math.round(bytes / 1e6);
  return `Downloading · ${megabytes(status.received_bytes)} of ${megabytes(status.total_bytes)} MB`;
}

/**
 * Says only whether the answer moved. Whether it SHOULD have moved depends on which fact the
 * operator edited, and the page cannot know that.
 */
export function pairVerdict(original: string, changed: string): string {
  return original === changed
    ? 'The answer stayed the same.'
    : 'The answer changed with the fact.';
}
