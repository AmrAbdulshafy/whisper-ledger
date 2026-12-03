
/**
 * Returns the configured Gemini models in priority order.
 *
 * Environment variables:
 * AI_MODEL=gemini-2.5-flash
 * AI_FALLBACK_MODELS=gemini-2.0-flash,gemini-2.5-pro
 *
 * The primary model is attempted first, followed by fallback models.
 */

export function getConfiguredGeminiModels(): string[] {
  const primary = (process.env.AI_MODEL ?? '').trim();

  const fallbacks = (process.env.AI_FALLBACK_MODELS ?? '')
    .split(',')
    .map((model) => model.trim())
    .filter((model) => model.length > 0);

  const orderedModels = [
    ...(primary ? [primary] : []),
    ...fallbacks,
  ];

  // Remove duplicates while preserving priority order.
  return [...new Set(orderedModels)];
}
