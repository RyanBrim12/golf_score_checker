// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import GolferScoreCard from '@/app/components/GolferScoreCard';

describe('GolferScoreCard', () => {
  it('shows late posting and invokes the match callback', () => {
    const onMatchClick = vi.fn();
    const { container } = render(
      <GolferScoreCard
        golfer={{
          clubCaddieName: 'Ada Lovelace',
          firstName: 'Ada',
          lastName: 'Lovelace',
          timeSlot: '8:10 AM',
          status: 'matched',
          score: 79,
          postedAt: '2026-05-03T12:00:00.000Z',
        }}
        date="2026-05-01"
        onMatchClick={onMatchClick}
      />,
    );

    expect(container.textContent).toMatch(/LATE/i);
    expect(screen.getAllByText('Tee time: 8:10 AM')).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: /Ada Lovelace/i })[0]);
    expect(onMatchClick).toHaveBeenCalledOnce();
  });

  it('renders unmatched and no-score status text', () => {
    const { rerender } = render(
      <GolferScoreCard
        golfer={{
          clubCaddieName: 'Ada Lovelace',
          firstName: 'Ada',
          lastName: 'Lovelace',
          status: 'unmatched',
        }}
        date="2026-05-01"
      />,
    );
    expect(screen.getAllByText('No GHIN golfer found').length).toBeGreaterThan(0);

    rerender(
      <GolferScoreCard
        golfer={{
          clubCaddieName: 'Ada Lovelace',
          firstName: 'Ada',
          lastName: 'Lovelace',
          status: 'no-score',
        }}
        date="2026-05-01"
      />,
    );
    expect(screen.getAllByText('No Score found').length).toBeGreaterThan(0);
  });
});
