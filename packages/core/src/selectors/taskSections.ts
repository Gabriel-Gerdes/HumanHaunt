import { COMPLETED_CATEGORY_ID } from '../events/payloads';

import type { GameState, TaskState } from '../state/types';

export const UNCATEGORIZED_SECTION_ID = 'uncategorized';

export interface TaskSection {
  readonly id: string;
  readonly title: string;
  readonly color: string | null;
  readonly isCompleted: boolean;
  readonly tasks: readonly TaskState[];
}

const DIACRITICS = /\p{M}/gu;

export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replaceAll(DIACRITICS, '').toLowerCase().trim();
}

/** Offline task search over task titles only (design doc: "Task Search"). */
export function isTaskSearchMatch(task: TaskState, query: string): boolean {
  const needle = normalizeSearchText(query);
  return needle === '' || normalizeSearchText(task.title).includes(needle);
}

/**
 * Groups visible tasks by category for the player UI. Open tasks stay in their category;
 * claimed tasks move to the system "Completed" section, which is always last.
 */
export function selectTaskSections(state: GameState, query = ''): TaskSection[] {
  const matching = state.tasks.filter((task) => isTaskSearchMatch(task, query));
  const open = matching.filter((task) => task.winner === null);
  const sections: TaskSection[] = state.categories.map((category) => ({
    id: category.id,
    title: category.name,
    color: category.color,
    isCompleted: false,
    tasks: open.filter((task) => task.categoryId === category.id),
  }));
  sections.push(
    {
      id: UNCATEGORIZED_SECTION_ID,
      title: 'Other',
      color: null,
      isCompleted: false,
      tasks: open.filter((task) => task.categoryId === null),
    },
    {
      id: COMPLETED_CATEGORY_ID,
      title: 'Completed',
      color: null,
      isCompleted: true,
      tasks: matching.filter((task) => task.winner !== null),
    },
  );
  return sections.filter((section) => section.tasks.length > 0);
}
