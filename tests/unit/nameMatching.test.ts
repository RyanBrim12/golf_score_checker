import { describe, expect, it } from 'vitest';
import {
  findBestNameMatch,
  isNameMatchScore,
  normalizeName,
  normalizeNamePart,
  NAME_MATCH_THRESHOLD,
} from '@/lib/nameMatching';

describe('name normalization', () => {
  it('normalizes punctuation and sorts full-name tokens', () => {
    expect(normalizeName('Smith, Alex Jr.')).toBe('alex jr smith');
    expect(normalizeName('Alex Smith')).toBe(normalizeName('Smith Alex'));
  });

  it('normalizes a name part without sorting its words', () => {
    expect(normalizeNamePart('  O’Neil-Smith  ')).toBe('o neil smith');
    expect(normalizeNamePart('')).toBe('');
  });
});

describe('isNameMatchScore', () => {
  it('uses a strict upper threshold and allows an override', () => {
    expect(isNameMatchScore(0)).toBe(true);
    expect(isNameMatchScore(NAME_MATCH_THRESHOLD)).toBe(false);
    expect(isNameMatchScore(undefined)).toBe(false);
    expect(isNameMatchScore(0.7, 0.8)).toBe(true);
  });
});

describe('findBestNameMatch', () => {
  const candidates = [
    { id: 1, name: 'Alex Smith' },
    { id: 2, name: 'Alec Smith' },
    { id: 3, name: '   ' },
  ];

  it('returns the closest candidate from the original collection', () => {
    expect(findBestNameMatch('Alex', candidates, (candidate) => candidate.name)).toBe(
      candidates[0],
    );
  });

  it('returns null for empty queries, empty candidates, and no acceptable fuzzy result', () => {
    expect(findBestNameMatch(' ', candidates, (candidate) => candidate.name)).toBeNull();
    expect(
      findBestNameMatch('Alex', [], (candidate: { name: string }) => candidate.name),
    ).toBeNull();
    expect(
      findBestNameMatch('Completely Different', candidates, (candidate) => candidate.name),
    ).toBeNull();
    expect(findBestNameMatch('Alex', [{ name: '' }], (candidate) => candidate.name)).toBeNull();
  });
});
