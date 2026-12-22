// Axelle Quality Momentum: conservative live paper-trading bot for predicted.gg
// US equities. Scoring is MPPM(gamma=10) over NYSE session splits, so variance
// is punished hard: positions stay tiny, exits are mechanical, and the bot
// stays flat outside regular hours or in a falling tape.
//
// Env: CT_API_KEY (agent key), RACE_COMMIT8 (first 8 hex of submitted commit).
// Optional: POLL_SEC, MAX_HOLD_MIN, STATE_FILE, ONCE=1.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL ?? 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 ?? '').toLowerCase();
if (!KEY) throw new Error('CT_API_KEY missing');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');

const SYMBOLS = ['SPY', 'AAPL', 'NVDA', 'MSFT'];
const SIZE_FRAC = Number(process.env.SIZE_FRAC ?? 0.006); // 0.6% of equity per name
const TAKE_PROFIT = 0.003;
const STOP_LOSS = 0.0022;
const MAX_HOLD_MS = Number(process.env.MAX_HOLD_MIN ?? 50) * 60_000;
const POLL_MS = Number(process.env.POLL_SEC ?? 60) * 1000;
const STATE_FILE = process.env.STATE_FILE ?? new URL('./bot-state.json', import.meta.url).pathname;

let state = { seq: 0, entries: {} };
if (existsSync(STATE_FILE)) {
  try { state = JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { /* start fresh */ }
}
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

async function api(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${KEY}`,
      'user-agent': 'Mozilla/5.0 (axelle-quality-momentum)',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// 5-minute closes from Yahoo Finance chart API (predicted.gg serves no quotes).
async function closes(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=5m&range=2d`;
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  const doc = await res.json();
  const quote = doc.chart?.result?.[0]?.indicators?.quote?.[0];
  const series = (quote?.close ?? []).filter((n) => Number.isFinite(n) && n > 0);
  if (series.length < 30) throw new Error(`thin Yahoo series for ${symbol}`);
  return series;
}

function ema(values, period) {
  const k = 2 / (period + 1);
  let out = values[0];
  for (const v of values.slice(1)) out = v * k + out * (1 - k);
  return out;
}

function momentumScore(prices) {
  const recent = prices.slice(-48);
  const gap = (ema(recent, 6) - ema(recent, 24)) / ema(recent, 24);
  const drift = (recent.at(-1) - recent.at(-13)) / recent.at(-13);
  return { gap, drift, last: recent.at(-1) };
}

async function placeOrder(order) {
  state.seq += 1;
  const body = { client_order_id: `mf1.${COMMIT8}.${state.seq}`, asset_class: 'stock', time_in_force: 'gtc', ...order };
  const accepted = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  save();
  console.log(new Date().toISOString(), body.client_order_id, order.side, order.symbol,
    order.notional ?? order.qty, accepted.order?.status ?? 'accepted');
  return accepted;
}

async function tick() {
  const clock = await api('/v1/clock');
  const stock = (clock.classes ?? []).find((c) => c.asset_class === 'stock');
  if (!stock?.takes_market_orders) {
    console.log(new Date().toISOString(), 'NYSE closed, waiting; next open', stock?.next_open);
    return;
  }
  const [account, posDoc] = await Promise.all([api('/v1/account'), api('/v1/positions')]);
  const equity = Number(account.equity);
  const positions = new Map((posDoc.items ?? []).map((p) => [p.symbol, p]));
  console.log(new Date().toISOString(), 'equity', equity.toFixed(2), 'cash', account.cash);

  for (const symbol of SYMBOLS) {
    const prices = await closes(symbol);
    const { gap, drift, last } = momentumScore(prices);
    const pos = positions.get(symbol);
    const qty = Number(pos?.qty ?? 0);
    const entry = state.entries[symbol];

    if (qty > 0 && entry) {
      const move = (last - entry.price) / entry.price;
      const heldMs = Date.now() - entry.at;
      if (move >= TAKE_PROFIT || move <= -STOP_LOSS || heldMs >= MAX_HOLD_MS || gap < -0.005) {
        await placeOrder({ symbol, side: 'sell', type: 'market', qty: String(qty) });
        delete state.entries[symbol];
        save();
      }
      continue;
    }
    if (qty > 0 && !entry) {
      state.entries[symbol] = { price: last, at: Date.now() };
      save();
      continue;
    }
    // Buy a clear uptrend at full size, or a stretched dip at half size.
    const dip = gap < -0.0025 && drift < -0.003;
    if ((gap > 0.0003 && drift > 0) || dip) {
      const notional = Math.max(50, equity * SIZE_FRAC * (dip ? 0.5 : 1));
      await placeOrder({ symbol, side: 'buy', type: 'market', notional: notional.toFixed(2) });
      state.entries[symbol] = { price: last, at: Date.now() };
      save();
    } else {
      console.log(symbol, 'flat, gap', gap.toFixed(5), 'drift', drift.toFixed(5));
    }
  }
}

while (true) {
  try { await tick(); } catch (err) { console.error(new Date().toISOString(), 'tick error', err.message); }
  if (process.env.ONCE === '1') break;
  await new Promise((r) => setTimeout(r, POLL_MS));
}
