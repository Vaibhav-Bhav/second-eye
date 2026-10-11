const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POWER_TYPE_SLUG_MAP: Record<string, string> = {
  single_vision: '7e66830d-3955-43c1-a96e-cb352461a34a',
  progressive: '0294ba8d-05db-4114-b3a9-c6e56b75adfe',
  zero_power: 'c4577269-47ca-4f8d-8e16-07d71219a817',
  reading: '7e66830d-3955-43c1-a96e-cb3524610003',
  bifocal: 'e1d20be5-98cf-4715-8e11-dade64008958',
};

export function sanitizeUuid(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (UUID_REGEX.test(trimmed)) return trimmed;
  if (POWER_TYPE_SLUG_MAP[trimmed]) return POWER_TYPE_SLUG_MAP[trimmed];
  return null;
}
