import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isValidScoreDate,
  parseNameInput,
  parseNullableGhin,
  parseNullableSweepsId,
  parsePositiveGhin,
  validateStringInput,
} from '@/lib/validation';

describe('validateStringInput', () => {
  it('accepts trimmed strings at the requested length boundaries', () => {
    expect(validateStringInput(' x ', 1, 1)).toBe(true);
    expect(validateStringInput('  ', 0, 0)).toBe(true);
  });

  it('rejects non-strings and strings outside the trimmed length range', () => {
    expect(validateStringInput(null)).toBe(false);
    expect(validateStringInput(7)).toBe(false);
    expect(validateStringInput('   ')).toBe(false);
    expect(validateStringInput('x', 2)).toBe(false);
    expect(validateStringInput('abc', 1, 2)).toBe(false);
  });
});

describe('parseNameInput', () => {
  it('trims valid names and permits the maximum name length', () => {
    expect(parseNameInput('  Alex Golfer  ')).toBe('Alex Golfer');
    expect(parseNameInput('a'.repeat(100))).toBe('a'.repeat(100));
  });

  it('rejects blank, oversized, non-string, and control-character names', () => {
    expect(parseNameInput('   ')).toBeNull();
    expect(parseNameInput('a'.repeat(101))).toBeNull();
    expect(parseNameInput(123)).toBeNull();
    expect(parseNameInput('Golfer\u0000Name')).toBeNull();
    expect(parseNameInput('Golfer\u007fName')).toBeNull();
  });
});

describe('score date validation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T12:00:00.000Z'));
  });

  it('accepts valid dates through today, including the ten-year boundary', () => {
    expect(isValidScoreDate('2016-12-09')).toBe(true);
    expect(isValidScoreDate('2024-02-29')).toBe(true);
    expect(isValidScoreDate('2026-12-09')).toBe(true);
  });

  it('rejects malformed, impossible, future, and out-of-range dates', () => {
    expect(isValidScoreDate(null)).toBe(false);
    expect(isValidScoreDate('2026-2-01')).toBe(false);
    expect(isValidScoreDate('2025-02-29')).toBe(false);
    expect(isValidScoreDate('2026-12-10')).toBe(false);
    expect(isValidScoreDate('2016-12-08')).toBe(false);
  });
});

describe('GHIN and Sweeps ID parsing', () => {
  it('parses only positive decimal GHIN strings within the supported range', () => {
    expect(parsePositiveGhin('00042')).toBe(42);
    expect(parsePositiveGhin('999999999')).toBe(999999999);
    expect(parsePositiveGhin(null)).toBeNull();
    expect(parsePositiveGhin('')).toBeNull();
    expect(parsePositiveGhin('0')).toBeNull();
    expect(parsePositiveGhin('-1')).toBeNull();
    expect(parsePositiveGhin('1.5')).toBeNull();
    expect(parsePositiveGhin('1000000000')).toBeNull();
    expect(parsePositiveGhin('9007199254740992')).toBeNull();
  });

  it('distinguishes nullable identifiers from invalid identifiers', () => {
    expect(parseNullableGhin(null)).toBeNull();
    expect(parseNullableGhin(42)).toBe(42);
    expect(parseNullableGhin('42')).toBeUndefined();
    expect(parseNullableGhin(0)).toBeUndefined();
    expect(parseNullableGhin(1000000000)).toBeUndefined();

    expect(parseNullableSweepsId(null)).toBeNull();
    expect(parseNullableSweepsId(2147483647)).toBe(2147483647);
    expect(parseNullableSweepsId(2147483648)).toBeUndefined();
    expect(parseNullableSweepsId(-1)).toBeUndefined();
    expect(parseNullableSweepsId(1.5)).toBeUndefined();
  });
});
