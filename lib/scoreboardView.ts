import type { GolferScore } from './types';

export function getInitialScoreboardDate(now: Date = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setUTCDate(now.getUTCDate() - 1);
  return yesterday.toISOString().slice(0, 10);
}

export function filterGolfers(golfers: GolferScore[], search: string): GolferScore[] {
  const normalizedSearch = search.trim().toLowerCase();
  if (!normalizedSearch) return golfers;

  return golfers.filter((golfer) => {
    const searchableValues = [
      golfer.firstName ?? '',
      golfer.lastName ?? '',
      `${golfer.matchedFirstName ?? ''} ${golfer.matchedLastName ?? ''}`.trim(),
    ];

    return searchableValues.some((value) => value.toLowerCase().includes(normalizedSearch));
  });
}

export function sortGolfers(golfers: GolferScore[]): GolferScore[] {
  return [...golfers].sort((a, b) => {
    if (a.status !== b.status) {
      const priority = (status: GolferScore['status']) =>
        status === 'no-score' ? 0 : status === 'matched' ? 1 : 2;
      const statusOrder = priority(a.status) - priority(b.status);
      if (statusOrder !== 0) return statusOrder;
    }
    if (a.lastName !== b.lastName) return a.lastName < b.lastName ? -1 : 1;
    if (a.firstName !== b.firstName) return a.firstName < b.firstName ? -1 : 1;
    return 0;
  });
}

export function countMatchedGolfers(golfers: GolferScore[]): number {
  return golfers.length - golfers.filter((golfer) => golfer.status === 'unmatched').length;
}

export function countGolfersWithScores(golfers: GolferScore[]): number {
  return golfers.filter((golfer) => golfer.status === 'matched').length;
}

export function updateGolferByName(
  golfers: GolferScore[] | null,
  targetName: string,
  update: (golfer: GolferScore) => GolferScore,
): GolferScore[] | null {
  return golfers
    ? golfers.map((golfer) => (golfer.clubCaddieName === targetName ? update(golfer) : golfer))
    : null;
}
