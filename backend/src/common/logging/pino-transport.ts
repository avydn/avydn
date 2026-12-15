/**
 * Pretty logs only when pino-pretty is installed (devDependencies).
 * Production images prune it; NODE_ENV=development on those images must still boot.
 */
export function resolvePinoTransport(
  nodeEnv = process.env.NODE_ENV,
): { target: string; options: { singleLine: boolean } } | undefined {
  if (nodeEnv === 'production') {
    return undefined;
  }

  try {
    require.resolve('pino-pretty');
  } catch {
    return undefined;
  }

  return { target: 'pino-pretty', options: { singleLine: true } };
}
