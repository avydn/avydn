// Login-path baseline: wrong-password attempts from one IP.
// The auth throttler allows 10 req/60s per IP, so a key point of this run is
// observing 429 RATE_LIMIT responses (metric login_rate_limited) rather than
// raw throughput. Run: BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/login.js
import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:3001/api/v1').replace(/\/$/, '');

const rateLimited = new Rate('login_rate_limited');

export const options = {
  vus: 5,
  duration: '20s',
  thresholds: {
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({ email: 'nobody@loadtest.local', password: 'wrong-password-123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, {
    'login status is 401 or 429 (never 5xx)': (r) => r.status === 401 || r.status === 429,
  });
  rateLimited.add(res.status === 429);
}
