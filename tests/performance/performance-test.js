// SmartStock AI - performance test (Grafana k6)
//
// Workflow under test ("Smart Inventory Management" + "Business Analytics Dashboard"):
//   1. setup():  POST /api/auth/login            -> one login, the token is shared by all virtual users
//   2. each iteration of a virtual user:
//        GET /api/forecast?days=30   inventory + demand indicators (reads products, batches, sales)
//        GET /api/analytics          warehouse analytics (reads the star schema and runs the backtest)
//
// Run it with tests/performance/run-tests.sh (see README.md in this folder), or by hand:
//   ADMIN_PASSWORD='...' k6 run -e VUS=5 -e DURATION=60s tests/performance/performance-test.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000';
const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@smartstock.com';
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD;
const FORECAST_DAYS = Number(__ENV.FORECAST_DAYS || 30);
const VUS = Number(__ENV.VUS || 1);
const DURATION = __ENV.DURATION || '60s';
const THINK_TIME = Number(__ENV.THINK_TIME || 1);

// Guardrails: only a local HTTP target and at most 20 virtual users.
// (The deployed site runs on free hosting and a shared free database. Do NOT load-test it.)
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE_URL)) {
  throw new Error('Only a local HTTP target is allowed (http://localhost:4000).');
}
if (!Number.isInteger(VUS) || VUS < 1 || VUS > 20) {
  throw new Error('VUS must be a whole number between 1 and 20.');
}
if (!ADMIN_PASSWORD) {
  throw new Error('Set ADMIN_PASSWORD (the password of the admin account on the LOCAL database).');
}

// Time of the whole workflow (both requests), because one user action = two HTTP requests.
const workflowDuration = new Trend('workflow_duration', true);

export const options = {
  vus: VUS,
  duration: DURATION,
  maxRedirects: 0,

  // Performance acceptance criteria (see test-plan.md).
  thresholds: {
    http_req_duration: ['avg<1000', 'p(95)<1500'],
    http_req_failed: [
      'rate<0.01',
      // Safety stop: abort the run when more than 10% of requests fail.
      { threshold: 'rate<0.10', abortOnFail: true, delayAbortEval: '15s' },
    ],
    checks: ['rate>0.99'],
  },

  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

// Runs once before the load starts. A failed login stops the whole test (this is part of the smoke test).
export function setup() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '10s' },
  );
  const ok = check(res, {
    'login: HTTP 200': (r) => r.status === 200,
    'login: token received': (r) => {
      try { return typeof r.json('token') === 'string'; } catch (e) { return false; }
    },
  });
  if (!ok) {
    throw new Error(`Login failed (HTTP ${res.status}). Is the backend running and is ADMIN_PASSWORD correct?`);
  }
  return { token: res.json('token') };
}

function json(r) {
  try { return r.json(); } catch (e) { return null; }
}

export default function (data) {
  const params = { headers: { Authorization: `Bearer ${data.token}` }, timeout: '10s' };
  const started = Date.now();

  // ---- Request 1: inventory + demand indicators ----
  const forecast = http.get(`${BASE_URL}/api/forecast?days=${FORECAST_DAYS}`, params);
  check(forecast, {
    'forecast: HTTP 200': (r) => r.status === 200,
    'forecast: has products': (r) => {
      const d = json(r);
      return d !== null && Array.isArray(d.products) && d.products.length > 0;
    },
    // Business rules: the summary matches the list, and stock is never negative.
    'forecast: summary matches product list': (r) => {
      const d = json(r);
      return d !== null && d.summary && d.summary.products === d.products.length;
    },
    'forecast: stock is never negative': (r) => {
      const d = json(r);
      return d !== null && Array.isArray(d.products) && d.products.every((p) => Number(p.sellableStock) >= 0);
    },
  });

  // ---- Request 2: warehouse analytics ----
  const analytics = http.get(`${BASE_URL}/api/analytics`, params);
  check(analytics, {
    'analytics: HTTP 200': (r) => r.status === 200,
    'analytics: has overview and backtest': (r) => {
      const d = json(r);
      return d !== null && d.overview !== undefined && d.backtest !== undefined;
    },
    'analytics: 7 weekday rows': (r) => {
      const d = json(r);
      return d !== null && Array.isArray(d.byWeekday) && d.byWeekday.length === 7;
    },
  });

  workflowDuration.add(Date.now() - started);
  sleep(THINK_TIME);
}
