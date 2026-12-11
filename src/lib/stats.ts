/** Rounded share in percent; null when there is nothing to divide by. */
export const percentage = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Rounded mean; null for an empty list. */
export const average = (values: readonly number[]): number | null =>
  values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
