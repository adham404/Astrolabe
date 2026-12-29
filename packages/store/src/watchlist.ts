/** Clerk limits a user's metadata to 8 KB, so the list is capped well below that. */
export const WATCHLIST_LIMIT = 100;

/** Reads the watchlist from Clerk user metadata, ignoring anything malformed. */
export function readWatchlist(metadata: Record<string, unknown> | null | undefined): number[] {
  const list = metadata?.watchlist;
  return Array.isArray(list) ? list.filter((id): id is number => Number.isInteger(id)) : [];
}

export function toggleWatched(list: readonly number[], id: number): number[] {
  return list.includes(id)
    ? list.filter((other) => other !== id)
    : [...list, id].slice(-WATCHLIST_LIMIT);
}
