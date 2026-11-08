# CoolBikesCo on Adyen

A mock bicycle shop in the Netherlands, built against Adyen's test environment from the public docs in under two hours, for Adyen's Developer Relations Engineer case study. Composed of:
- Node
- Express
- The official `@adyen/api-library`
- Web Drop-in v6
- Sessions flow.

The code is the smaller half. The larger half is [Friction Log](FRICTION_LOG.md): a timestamped record of every place the docs, the Customer Area, the SDK, or the AI assistant got in the way, and what it cost.

## What it does

- `/` lists three bikes. Click one.
- `/checkout?product=…` creates a Checkout session (`POST /sessions`) for that bike's server-side price and mounts Drop-in. Card and iDEAL in test.
- `/redirect` finishes redirect payment methods (iDEAL, 3DS) with `redirectResult`.
- `POST /api/webhooks/notifications` verifies standard webhooks with the SDK's `hmacValidator`, dedupes on (pspReference, eventCode), and records them; read them at `/api/webhooks/received`.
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
3. Generate an HMAC key and click **save**.
4. Paste the HMAC key you copied from Adyen's Customer Area in `.env`.

## iDEAL

Test cards and the iDEAL test issuer (`TESTNL2A`) are listed in Adyen's [Test card numbers](https://docs.adyen.com/development-resources/test-cards-and-credentials/test-card-numbers) article.

> Note: For the test card you choose, be sure to use the exact card details listed on the page.

## Built with

Claude Code is the coding assistant I used to build CoolBikesCo and work with day to day. 

Where it read Adyen's spec right and where it didn't is in the [Friction Log](FRICTION_LOG.md), marked **AI**.
