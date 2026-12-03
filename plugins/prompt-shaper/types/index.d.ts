/** A prompt rewritten in the four parts; a part the prompt does not give is null. */
export type Shaped = {
  work: string;
  why: string | null;
  constraints: readonly string[] | null;
  done: readonly string[] | null;
};
