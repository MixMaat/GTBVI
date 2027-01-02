// Cosmetic wire identifier; this is deliberately not the local asset registry.
// Keep the constraints in sync with MP-05-riders-dynamic SQL.
export const MAX_RIDER_ID_LENGTH = 48;

export function validRiderId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= MAX_RIDER_ID_LENGTH &&
    /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value) && !/[^a-z0-9-]/.test(value);
}

export function normalizeRiderId(value: unknown): string {
  return validRiderId(value) ? value : 'player';
}
