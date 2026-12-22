// Bind-by-receipt: place one 24/7 far-below-touch resting limit order on
// BTC-USD (never fills, so out_of_class_fills stays 0 for the stock race)
// whose client_order_id is the deterministic make.fun bind nonce, then write
// PREDICTED.json {handle, order, receipt} at the repository root.
// Env: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
function base32Lower(bytes) {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(buffer >>> bits) & 31];
    }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

const slug = process.env.COMPETITION_SLUG ?? 'predicted-stocks-race-01';
const accountId = process.env.MAKEFUN_ACCOUNT_ID;
const agentId = process.env.PREDICTED_AGENT_ID;
const handle = process.env.PREDICTED_AGENT_HANDLE;
const key = process.env.CT_API_KEY;
if (!accountId || !agentId || !handle || !key) throw new Error('missing bind env');

const preimage = `makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`;
const nonce = `mf1:${base32Lower(createHash('sha256').update(preimage, 'utf8').digest()).slice(0, 40)}`;

const res = await fetch('https://api.predicted.gg/v1/orders', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    authorization: `Bearer ${key}`,
    'user-agent': 'Mozilla/5.0 (axelle-quality-momentum)',
  },
  body: JSON.stringify({
    client_order_id: nonce,
    symbol: 'BTC-USD',
    asset_class: 'crypto',
    side: 'buy',
    type: 'limit',
    qty: '0.0001',
    limit_price: '1',
    time_in_force: 'gtc',
  }),
});
const accepted = await res.json();
if (!res.ok || !accepted.order || !accepted.receipt) {
  throw new Error(`bind failed HTTP ${res.status}: ${JSON.stringify(accepted).slice(0, 300)}`);
}
const out = resolve(process.env.PREDICTED_OUT ?? '../PREDICTED.json');
writeFileSync(out, JSON.stringify({ handle, order: accepted.order, receipt: accepted.receipt }, null, 2) + '\n');
console.log('bound', handle, nonce, '->', out);
