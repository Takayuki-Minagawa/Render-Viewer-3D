export type TransformMode = "translate" | "rotate" | "scale";
export type TransformSpace = "world" | "local";

export interface EditorState {
  readonly selectedObjectId: string | null;
  readonly transformMode: TransformMode;
  readonly transformSpace: TransformSpace;
  readonly transformSnap: boolean;
}

export interface EditorStoreInitialState {
  readonly selectedObjectId: string | null;
  readonly transformMode: TransformMode;
  readonly transformSpace?: TransformSpace;
  readonly transformSnap?: boolean;
}

export type EditorListener = (state: EditorState) => void;

export class EditorStore {
  readonly #listeners = new Set<EditorListener>();
  #state: EditorState;

  constructor(initialState: EditorStoreInitialState) {
    this.#state = Object.freeze({
      selectedObjectId: initialState.selectedObjectId,
      transformMode: initialState.transformMode,
      transformSpace: initialState.transformSpace ?? "world",
      transformSnap: initialState.transformSnap ?? false,
    });
  }

  getSnapshot(): EditorState {
    return this.#state;
  }

  setSelectedObjectId(selectedObjectId: string | null): void {
    this.#publish({ ...this.#state, selectedObjectId });
  }

  setTransformMode(transformMode: TransformMode): void {
    this.#publish({ ...this.#state, transformMode });
  }

  setTransformSpace(transformSpace: TransformSpace): void {
    this.#publish({ ...this.#state, transformSpace });
  }

  toggleTransformSpace(): void {
    this.setTransformSpace(
      this.#state.transformSpace === "world" ? "local" : "world",
    );
  }

  setTransformSnap(transformSnap: boolean): void {
    this.#publish({ ...this.#state, transformSnap });
  }

  toggleTransformSnap(): void {
    this.setTransformSnap(!this.#state.transformSnap);
  }

  subscribe(listener: EditorListener): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  #publish(nextState: EditorState): void {
    if (
      nextState.selectedObjectId === this.#state.selectedObjectId &&
      nextState.transformMode === this.#state.transformMode &&
      nextState.transformSpace === this.#state.transformSpace &&
      nextState.transformSnap === this.#state.transformSnap
    ) {
      return;
    }

    this.#state = Object.freeze(nextState);
    for (const listener of this.#listeners) listener(this.#state);
  }
}
