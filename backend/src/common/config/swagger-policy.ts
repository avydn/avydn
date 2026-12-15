/**
 * Swagger UI / OpenAPI JSON is a development aid: never expose it in production.
 * (Remaining third of predecessor item 12; avydn issue #3.)
 */
export function isSwaggerEnabled(nodeEnv: string): boolean {
  return nodeEnv !== 'production';
}
