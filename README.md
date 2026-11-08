# CoolBikesCo on Adyen

A bicycle shop in the Netherlands, built against Adyen's test environment from the public docs in under two hours, for Adyen's Developer Relations Engineer case study. Node, Express, the official `@adyen/api-library`, Web Drop-in v6, Sessions flow.

The code is the smaller half. The larger half is [`FRICTION_LOG.md`](FRICTION_LOG.md): a timestamped record of every place the docs, the Customer Area, the SDK, or the AI assistant got in the way, and what it cost.

## What it does

- `/` lists three bikes. Click one.
- `/checkout?product=…` creates a Checkout session (`POST /sessions`) for that bike's server-side price and mounts Drop-in. Card and iDEAL in test.
- `/redirect` finishes redirect payment methods (iDEAL, 3DS) with `redirectResult`.
- `POST /api/webhooks/notifications` verifies standard webhooks with the SDK's `hmacValidator`, dedupes on (pspReference, eventCode), and records them; read them at `/api/webhooks/received`.
- `POST /api/refunds`, `/api/reversals`, `/api/captures`: the modification calls, by request, not from Customer Area.

The server never sees card details; Drop-in collects them inside Adyen's iframe.

## Run it

```
cp .env.example .env     # fill in from Customer Area: Developers > API credentials
npm install
npm start                # http://localhost:8082
```

Webhooks need a public URL: `cloudflared tunnel --url http://localhost:8082`, then point a Standard webhook at `https://<tunnel>/api/webhooks/notifications`, generate an HMAC key, **save**, and put the key in `.env`.

Test cards and the iDEAL test issuer (`TESTNL2A`) are on Adyen's test-cards page; use the expiry from that page.

## Built with

Claude Code as the coding assistant, the way I work day to day. Where it read Adyen's spec right and where it didn't is in the friction log, marked **AI**.
