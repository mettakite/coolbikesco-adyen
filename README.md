# CoolBikesCo on Adyen

A mock bicycle shop in the Netherlands, built against Adyen's test environment from the public docs in under two hours, for Adyen's Developer Relations Engineer case study. Composed of:
- Node and Express
- The official `@adyen/api-library`
- Web Drop-in v6, using the Sessions flow

The code is the smaller half. The larger half is [Friction Log](FRICTION_LOG.md): a timestamped record of every place the docs, the Customer Area, the SDK, or the AI assistant got in the way, and what it cost.

## What it does

- `/` lists three bikes. Click one.
- `/checkout?product=…` creates a Checkout session (`POST /sessions`) for that bike's server-side price and mounts Drop-in. Card and iDEAL in test.
- `/redirect` finishes redirect payment methods (iDEAL, 3DS) with `redirectResult`.
- `POST /api/webhooks/notifications` receives standard webhooks: verifies each with the SDK's `hmacValidator`, dedupes on (pspReference, eventCode), records it.
- `/api/webhooks/received` shows what's been recorded.
- `POST /api/refunds`, `/api/reversals`, `/api/captures`: the modification calls, by request, not from Customer Area.

The server never sees card details; Drop-in collects them inside Adyen's iframe.

## Run it

To run CoolBikesCo on your own machine, download this repo and open Terminal:

```
cp .env.example .env     # Grab your API credentials from Adyen's Customer Area: Developers > API credentials
npm install
npm start                # Open http://localhost:8082 in your browser
```

## Webhooks

Webhooks need a public URL - to set it up:

1. Run `cloudflared tunnel --url http://localhost:8082` in your terminal.
2. In Adyen's Customer Area, point a Standard webhook at `https://<tunnel>/api/webhooks/notifications`.
3. Generate an HMAC key, copy it, and click **Save changes**. Until you save, the webhook sends unsigned notifications and the test button reports a server error.
4. Paste the key into `.env` as `ADYEN_HMAC_KEY` and restart `npm start`.

## Test cards and iDEAL

- Cards: Adyen's [Test card numbers](https://docs.adyen.com/development-resources/test-cards-and-credentials/test-card-numbers). Use the exact expiry listed with the card; a plausible future date is refused as `DECLINED Expiry Incorrect`.
- iDEAL: in the bank list, choose the test issuer `TESTNL2A`, then pick an outcome.
  - See Adyen's [Alternative payment method credentials](https://docs.adyen.com/development-resources/test-cards-and-credentials/alternative-payment-method-credentials) article for details.
  - Please note, as stated in Adyen's article, the iDEAL test environment is unreliable.

## How it was built

Claude Code was the coding assistant, the way I work day to day.

Where it read Adyen's spec right and where it didn't is in the [Friction Log](FRICTION_LOG.md), marked **AI**.
