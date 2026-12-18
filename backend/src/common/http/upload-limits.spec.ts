import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_KNOWLEDGE_FILE_BYTES } from '../../modules/knowledge/domain/file-rules';

// nginx is the only public port (all three composes), so its body cap must
// never be lower than the largest upload the API accepts (#120). Keep this
// file in sync with `nginx/default.conf`.
const NGINX_CONF = join(__dirname, '../../../../nginx/default.conf');

const SIZE_UNITS: Record<string, number> = {
  '': 1,
  k: 1024,
  m: 1024 * 1024,
  g: 1024 * 1024 * 1024,
};

function parseSize(value: string, unit: string): number {
  const bytes = Number(value) * (SIZE_UNITS[unit.toLowerCase()] ?? NaN);
  if (!Number.isFinite(bytes)) throw new Error(`bad size: ${value}${unit}`);
  // nginx treats 0 as "unlimited"; model it as Infinity so bounded checks fail.
  return bytes === 0 ? Infinity : bytes;
}

function bodyLimits(source: string): Array<{ index: number; bytes: number }> {
  const pattern = /client_max_body_size\s+(\d+)([kKmMgG]?)\s*;/g;
  return [...source.matchAll(pattern)].map((match) => ({
    index: match.index ?? 0,
    bytes: parseSize(match[1], match[2]),
  }));
}

function locationBlock(source: string, header: string): string | null {
  const match = new RegExp(
    `${header.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*\\{`,
  ).exec(source);
  if (!match) return null;
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(match.index + match[0].length, i);
      }
    }
  }
  return null;
}

describe('public gateway upload limits', () => {
  const conf = readFileSync(NGINX_CONF, 'utf8');
  const limits = bodyLimits(conf);
  const firstLocation = conf.search(/^\s*location\s/m);
  const serverLimit =
    limits.find((limit) => limit.index < firstLocation)?.bytes ?? Infinity;
  const apiBlock = locationBlock(conf, 'location ^~ /api/');
  const apiOverride = apiBlock ? bodyLimits(apiBlock).at(-1)?.bytes : undefined;
  const apiLimit = apiOverride ?? serverLimit;

  it('lets the 20MB knowledge upload plus multipart overhead reach the API', () => {
    expect(apiLimit).toBeGreaterThanOrEqual(
      MAX_KNOWLEDGE_FILE_BYTES + 64 * 1024,
    );
  });

  it('keeps every public body cap bounded (no nginx "unlimited")', () => {
    expect(Number.isFinite(apiLimit)).toBe(true);
    expect(apiLimit).toBeLessThanOrEqual(64 * 1024 * 1024);
    expect(Number.isFinite(serverLimit)).toBe(true);
    expect(serverLimit).toBeLessThanOrEqual(apiLimit);
  });
});
