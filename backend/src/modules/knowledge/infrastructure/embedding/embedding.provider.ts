export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface EmbeddingProvider {
  /** Deterministic dimension; must match the vector column. */
  readonly dimensions: number;
  /** False when the configured provider has no credentials. */
  readonly available: boolean;
  /** Never log the input texts: they may contain document content. */
  embed(texts: string[]): Promise<number[][]>;
}
