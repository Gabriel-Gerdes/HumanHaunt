import { fail, ok } from '@humanhaunt/core';

import type { HostGameInput } from './appController';
import type { Result } from '@humanhaunt/core';

const DEFAULT_TASK_POINTS = 10;
const FIELD_SEPARATOR = '|';

/** The host screen's raw text fields: one team, category or task per line. */
export interface HostForm {
  readonly name: string;
  readonly pin: string;
  readonly pointsVisible: boolean;
  readonly teamsText: string;
  readonly categoriesText: string;
  /** `Title | points | Category`; points and category are optional. */
  readonly tasksText: string;
}

type TaskInput = HostGameInput['tasks'][number];

const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

function parseTask(
  line: string,
  categoryNames: readonly string[],
  lineNumber: number,
): Result<TaskInput, string> {
  const [title = '', pointsText = '', categoryName = ''] = line
    .split(FIELD_SEPARATOR)
    .map((part) => part.trim());
  const basePoints = pointsText === '' ? DEFAULT_TASK_POINTS : Number(pointsText);
  if (!Number.isSafeInteger(basePoints) || basePoints < 0) {
    return fail(`Task line ${String(lineNumber)}: points must be a whole number.`);
  }
  if (categoryName === '') {
    return ok({ title, basePoints, categoryIndex: null });
  }
  const categoryIndex = categoryNames.findIndex(
    (name) => name.toLowerCase() === categoryName.toLowerCase(),
  );
  return categoryIndex === -1
    ? fail(`Task line ${String(lineNumber)}: unknown category "${categoryName}".`)
    : ok({ title, basePoints, categoryIndex });
}

function parseTasks(text: string, categoryNames: readonly string[]): Result<TaskInput[], string> {
  const tasks: TaskInput[] = [];
  for (const [index, line] of lines(text).entries()) {
    const task = parseTask(line, categoryNames, index + 1);
    if (!task.ok) {
      return task;
    }
    tasks.push(task.value);
  }
  return ok(tasks);
}

/** Validates the host form into a new-game request, assigning palette colors in order. */
export function parseHostForm(
  form: HostForm,
  palette: readonly string[],
): Result<HostGameInput, string> {
  const name = form.name.trim();
  if (name.length === 0) {
    return fail('Give the game a name.');
  }
  const teamNames = lines(form.teamsText);
  if (teamNames.length === 0) {
    return fail('Add at least one team.');
  }
  const categoryNames = lines(form.categoriesText);
  const colorAt = (index: number): string => palette[index % palette.length] ?? '#888888';
  const tasks = parseTasks(form.tasksText, categoryNames);
  if (!tasks.ok) {
    return tasks;
  }
  return ok({
    name,
    pin: form.pin,
    pointsVisible: form.pointsVisible,
    teams: teamNames.map((teamName, index) => ({ name: teamName, color: colorAt(index) })),
    categories: categoryNames.map((categoryName, index) => ({
      name: categoryName,
      color: colorAt(index + teamNames.length),
    })),
    tasks: tasks.value,
  });
}
