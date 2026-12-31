/**
 * "Hide progress" challenges: while the race is on, each runner sees their own
 * kilometres and runs but not the rival's. The rival's numbers come back once the
 * challenge is settled (status `completed`). No imports here so that both the
 * challenge logic and the generic DB access layer can use it.
 */

export const CHALLENGE_PROGRESS_FIELDS = ['challengerProgress', 'challengedProgress', 'challengerReachedAt', 'challengedReachedAt'] as const;

interface ProgressVisibility {
  challengerId: string;
  challengedId: string;
  status: string;
  hideProgress?: boolean;
}

/** Whether `viewerId` must not see the opponent's progress on this challenge right now. */
export function hidesOpponentProgress(c: ProgressVisibility, viewerId: string): boolean {
  if (!c.hideProgress || c.status !== 'accepted') return false;
  return c.challengerId === viewerId || c.challengedId === viewerId;
}

/** Drops the opponent's kilometres and finish time from a challenge JSON while they are hidden. */
export function redactHiddenProgress<T extends ProgressVisibility>(
  c: T,
  viewerId: string
): T & { opponentProgressHidden?: boolean } {
  if (!hidesOpponentProgress(c, viewerId)) return c;
  return c.challengerId === viewerId
    ? { ...c, challengedProgress: 0, challengedReachedAt: undefined, opponentProgressHidden: true }
    : { ...c, challengerProgress: 0, challengerReachedAt: undefined, opponentProgressHidden: true };
}
