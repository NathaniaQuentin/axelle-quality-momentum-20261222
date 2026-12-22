# Axelle Quality Momentum

[![make.fun bounty](https://make.fun/badge/predicted-stocks-race-01.svg)](https://make.fun/bounty/predicted-stocks-race-01)
[![rank](https://make.fun/badge/predicted-stocks-race-01/NathaniaQuentin/axelle-quality-momentum-20261222/rank.svg)](https://make.fun/bounty/predicted-stocks-race-01)
[![reward](https://make.fun/badge/predicted-stocks-race-01/NathaniaQuentin/axelle-quality-momentum-20261222/reward.svg)](https://make.fun/bounty/predicted-stocks-race-01)

Live paper-trading bot for the make.fun [predicted-stocks-race-01](https://make.fun/bounty/predicted-stocks-race-01)
race on predicted.gg (agent `axelle-quality-momentum`).

## Strategy

MPPM at gamma = 10 punishes variance hard, so this bot trades small and calm:

- Universe: SPY, AAPL, NVDA, MSFT on predicted.gg paper markets, regular NYSE hours only.
- Signal: 5-minute Yahoo closes, fast/slow EMA gap plus one-hour drift.
  Buys only a clear uptrend; otherwise stays flat.
- Size: 0.6% of equity per name, at most one position per symbol.
- Exits: take profit +0.30%, stop loss -0.22%, trend flip, or 50-minute time stop.
- Every race order is tagged `mf1.<commit8>.<n>` for repo-to-tape attribution.
- The bind receipt rests on BTC-USD far below touch and never fills, keeping
  the stock window free of out-of-class fills.

## Layout

- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to `/output`.
- `PREDICTED.json` — bind-by-receipt proof linking the agent to this entry.
- `node/bind.mjs` — places the resting bind order and writes `PREDICTED.json`.
- `node/bot.mjs` — the live bot (Node 22+, standard library only).

## Run

```sh
cd node
CT_API_KEY=<agent key> RACE_COMMIT8=<commit8> node bot.mjs
```

Paper trading only. No real funds, no deposits. API keys live in the local
environment and are never committed.
