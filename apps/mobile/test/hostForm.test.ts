import { describe, expect, it } from 'vitest';

import { parseHostForm } from '@/services/hostForm';

import type { HostForm } from '@/services/hostForm';

const PALETTE = ['#111111', '#222222', '#333333'];

const FORM: HostForm = {
  name: '  Haunted Hall ',
  pin: '4321',
  pointsVisible: false,
  teamsText: 'Ghosts\n\n  Ghouls  \n',
  categoriesText: 'Upstairs',
  tasksText: 'Find the candle | 15 | upstairs\nRing the bell\nOpen the crypt | 30',
};

describe('parseHostForm', () => {
  it('turns one-per-line text into teams, categories and tasks', () => {
    const result = parseHostForm(FORM, PALETTE);

    expect(result).toStrictEqual({
      ok: true,
      value: {
        name: 'Haunted Hall',
        pin: '4321',
        pointsVisible: false,
        teams: [
          { name: 'Ghosts', color: '#111111' },
          { name: 'Ghouls', color: '#222222' },
        ],
        categories: [{ name: 'Upstairs', color: '#333333' }],
        tasks: [
          { title: 'Find the candle', basePoints: 15, categoryIndex: 0 },
          { title: 'Ring the bell', basePoints: 10, categoryIndex: null },
          { title: 'Open the crypt', basePoints: 30, categoryIndex: null },
        ],
      },
    });
  });

  it.each([
    [{ name: ' ' }, 'Give the game a name.'],
    [{ teamsText: '\n' }, 'Add at least one team.'],
    [{ tasksText: 'Bad | many' }, 'Task line 1: points must be a whole number.'],
    [{ tasksText: 'A\nB | 5 | Cellar' }, 'Task line 2: unknown category "Cellar".'],
  ])('rejects %o', (change, error) => {
    expect(parseHostForm({ ...FORM, ...change }, PALETTE)).toStrictEqual({ ok: false, error });
  });
});
