import { describe, expect, it } from 'vitest';

import { selectStandings, visibleTaskPoints } from '../src/selectors/standings';
import { normalizeSearchText, selectTaskSections } from '../src/selectors/taskSections';
import { buildGameState } from '../src/state/buildGameState';

import { GAME_ID, T0, baseGame, claim, makeEvent } from './fixtures';

import type { GameEvent } from '../src/events/schemas';
import type { GameState } from '../src/state/types';

function build(events: readonly GameEvent[]): GameState {
  const state = buildGameState(events, { gameId: GAME_ID });
  if (state === null) {
    throw new Error('expected state');
  }
  return state;
}

const category = makeEvent(
  {
    type: 'admin_category_added',
    payload: { categoryId: 'cat-photo', name: 'Photo Tasks', color: '#ff8800', sortOrder: 1 },
  },
  { id: 'admin-cat', createdAt: T0 + 10, gameVersion: '1.1.0' },
);

const cafeTask = makeEvent(
  {
    type: 'admin_task_added',
    payload: {
      taskId: 'task-cafe',
      title: 'Selfie at the Café',
      basePoints: 7,
      sortOrder: 2,
      categoryId: 'cat-photo',
      phaseId: null,
      pointsVisible: false,
    },
  },
  { id: 'admin-cafe', createdAt: T0 + 11, gameVersion: '1.2.0' },
);

describe('task sections', () => {
  it('groups open tasks by category and moves claimed tasks to Completed', () => {
    const state = build([
      ...baseGame(),
      category,
      cafeTask,
      claim('c1', { teamId: 'team-1', claimedAt: T0 + 20 }),
    ]);
    const sections = selectTaskSections(state);

    expect(sections.map((section) => section.id)).toStrictEqual(['cat-photo', 'completed']);
    expect(sections[1]?.tasks.map((task) => task.id)).toStrictEqual(['task-photo-booth']);
  });

  it('searches titles ignoring case and accents', () => {
    const state = build([...baseGame(), category, cafeTask]);

    expect(
      selectTaskSections(state, 'cafe').flatMap((section) => section.tasks.map((task) => task.id)),
    ).toStrictEqual(['task-cafe']);
    expect(normalizeSearchText('  CAFÉ ')).toBe('cafe');
    expect(selectTaskSections(state, 'zzz')).toStrictEqual([]);
  });
});

describe('hidden points', () => {
  it('hides exact scores from players but always shows ranks', () => {
    const hidden = makeEvent(
      { type: 'admin_settings_updated', payload: { pointsVisible: false } },
      { id: 'admin-hide', createdAt: T0 + 5, gameVersion: '1.1.0' },
    );
    const state = build([
      ...baseGame(),
      hidden,
      claim('c1', { teamId: 'team-2', claimedAt: T0 + 20 }),
    ]);

    expect(selectStandings(state, 'player')).toMatchObject([
      { teamId: 'team-2', rank: 1, score: null },
      { teamId: 'team-1', rank: 2, score: null },
    ]);
    expect(selectStandings(state, 'admin')[0]?.score).toBe(10);
  });

  it('applies per-task visibility overrides', () => {
    const state = build([...baseGame(), category, cafeTask]);
    const cafe = state.tasks.find((task) => task.id === 'task-cafe')!;

    expect(visibleTaskPoints(cafe, 'player')).toBeNull();
    expect(visibleTaskPoints(cafe, 'admin')).toBe(7);
  });
});
