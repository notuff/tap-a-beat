export interface History<T> {
  get(): T;
  /** Changes in a row with the same `name`, such as dragging a slider, are undone in one go. */
  push(v: T, name?: string): void;
  undo(): T;
  redo(): T;
  canUndo(): boolean;
  canRedo(): boolean;
}

const MAX_STEPS = 200;

export function createHistory<T>(first: T): History<T> {
  let steps = [first];
  let at = 0;
  let lastName: string | undefined;

  const go = (to: number) => {
    at = Math.max(0, Math.min(steps.length - 1, to));
    lastName = undefined;
    return steps[at];
  };

  return {
    get: () => steps[at],
    push(v, name) {
      const continues = name !== undefined && name === lastName;
      steps = [...steps.slice(0, continues ? at : at + 1), v].slice(-(MAX_STEPS + 1));
      at = steps.length - 1;
      lastName = name;
    },
    undo: () => go(at - 1),
    redo: () => go(at + 1),
    canUndo: () => at > 0,
    canRedo: () => at < steps.length - 1,
  };
}
