export function getConfiguredGeminiModels(): string[] {
  const primary = (process.env.AI_MODEL || '').trim();
  const fallbacks = (process.env.AI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const ordered = primary ? [primary, ...fallbacks] : fallbacks;
  return Array.from(new Set(ordered));
}
