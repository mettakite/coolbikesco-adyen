// CoolBikesCo on Adyen.
//
// Sessions flow with Web Drop-in v6 and the official Node SDK (@adyen/api-library):
//
//   browser  --POST /api/sessions {productId}-->  this server  --PaymentsApi.sessions-->  Adyen
//   browser  <-- { id, sessionData } --  this server
//   Drop-in renders the payment methods, shopper pays, Adyen posts a webhook to /api/webhooks/notifications
//
// The server never sees card details; Drop-in collects them inside Adyen's iframe.
// Prices come from products.js on the server, never from the browser.
import "dotenv/config";
import express from "express";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// The SDK ships as CommonJS; named ESM imports fail ("Named export 'CheckoutAPI' not found"),
// so import the default and destructure. The docs show require() only.
import adyen from "@adyen/api-library";
const { Client, Config, EnvironmentEnum, CheckoutAPI, hmacValidator } = adyen;

import { PRODUCTS, findProduct, formatPrice } from "./products.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8082);
const MERCHANT_ACCOUNT = process.env.ADYEN_MERCHANT_ACCOUNT || "";
const CLIENT_KEY = process.env.ADYEN_CLIENT_KEY || "";
const RETURN_URL = process.env.RETURN_URL || `http://localhost:${PORT}/redirect`;

// --- Adyen client (SDK) -------------------------------------------------------------------
function checkoutApi() {
  const apiKey = (process.env.ADYEN_API_KEY || "").trim();
  if (!apiKey) throw new Error("ADYEN_API_KEY is not set. Copy .env.example to .env and fill it in.");
  const config = new Config({ apiKey, environment: EnvironmentEnum.TEST });
  return new CheckoutAPI(new Client(config));
}

// --- App ----------------------------------------------------------------------------------
const app = express();
app.use(express.json());
app.use("/static", express.static(join(__dirname, "public")));

// In-memory records for the demo. A real shop keeps these in a database.
const orders = new Map();        // reference -> { productId, pspReference, status }
const webhooks = [];             // accepted NotificationRequestItems
const seen = new Set();          // (pspReference|eventCode) already recorded

const page = (file, vars = {}) => {
  let html = readFileSync(join(__dirname, "public", file), "utf8");
  for (const [k, v] of Object.entries(vars)) html = html.replaceAll(`{{ ${k} }}`, String(v ?? ""));
  return html;
};

// Product list. Click a bike to go to its checkout.
app.get("/", (req, res) => {
  const cards = PRODUCTS.map(
    (p) => `<a class="card" href="/checkout?product=${p.id}">
      <h2>${p.name}</h2><p>${p.description}</p><p class="price">${formatPrice(p.priceMinor, p.currency)}</p></a>`,
  ).join("\n");
  res.type("html").send(page("index.html", { cards }));
});

// Checkout page for one product. Drop-in mounts here.
app.get("/checkout", (req, res) => {
  const product = findProduct(String(req.query.product || ""));
  if (!product) return res.status(404).type("html").send("<p>No such bike. <a href=\"/\">Back to the shop</a></p>");
  res.type("html").send(page("checkout.html", {
    client_key: CLIENT_KEY,
    product_id: product.id,
    product_name: product.name,
    product_price: formatPrice(product.priceMinor, product.currency),
  }));
});

// Create a Checkout session for the selected product.
app.post("/api/sessions", async (req, res) => {
  const product = findProduct(String(req.body?.productId || ""));
  if (!product) return res.status(400).json({ error: "unknown productId" });
  if (!MERCHANT_ACCOUNT) return res.status(500).json({ error: "ADYEN_MERCHANT_ACCOUNT is not set" });

  const reference = `cbc-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  try {
    const session = await checkoutApi().PaymentsApi.sessions(
      {
        merchantAccount: MERCHANT_ACCOUNT,
        amount: { currency: product.currency, value: product.priceMinor },
        reference,
        returnUrl: RETURN_URL,
        countryCode: "NL",
        shopperLocale: "en-US", // "nl-NL" for the real shop; en-US so the demo reads in English
        lineItems: [{ id: product.id, description: product.name, quantity: 1, amountIncludingTax: product.priceMinor }],
      },
      { idempotencyKey: randomUUID() },
    );
    orders.set(reference, { productId: product.id, status: "session-created" });
    console.log(`session ${session.id} reference=${reference} ${product.name} ${formatPrice(product.priceMinor)}`);
    res.json({ id: session.id, sessionData: session.sessionData, reference });
  } catch (err) {
    console.error("sessions failed:", err.statusCode, err.message);
    res.status(502).json({ error: err.message, status: err.statusCode });
  }
});

// Shopper returns here after a redirect payment method (iDEAL, 3DS). The page hands
// redirectResult back to Drop-in; the webhook remains the source of truth.
app.get("/redirect", (req, res) => {
  res.type("html").send(page("redirect.html", {
    client_key: CLIENT_KEY,
    session_id: req.query.sessionId || "",
    redirect_result: req.query.redirectResult || "",
  }));
});

// Bonus: refund by request, not from Customer Area.
app.post("/api/refunds", async (req, res) => {
  const { pspReference, amount, currency = "EUR" } = req.body || {};
  if (!pspReference || !amount) return res.status(400).json({ error: "pspReference and amount (minor units) are required" });
  try {
    const result = await checkoutApi().ModificationsApi.refundCapturedPayment(
      pspReference,
      { merchantAccount: MERCHANT_ACCOUNT, amount: { currency, value: Number(amount) }, reference: `refund-${pspReference}` },
      { idempotencyKey: randomUUID() },
    );
    console.log("refund requested", result.pspReference, result.status);
    res.json(result);
  } catch (err) {
    console.error("refund failed:", err.statusCode, err.message);
    res.status(502).json({ error: err.message, status: err.statusCode });
  }
});

// Bonus, second attempt: reverse. /reversals cancels an authorisation that hasn't been captured
// and refunds one that has, so the caller doesn't need to know which state the payment is in.
// (The SDK calls it refundOrCancelPayment; the endpoint is /payments/{pspReference}/reversals.)
app.post("/api/reversals", async (req, res) => {
  const { pspReference } = req.body || {};
  if (!pspReference) return res.status(400).json({ error: "pspReference is required" });
  try {
    const result = await checkoutApi().ModificationsApi.refundOrCancelPayment(
      pspReference,
      { merchantAccount: MERCHANT_ACCOUNT, reference: `reversal-${pspReference}` },
      { idempotencyKey: randomUUID() },
    );
    console.log("reversal requested", result.pspReference, result.status);
    res.json(result);
  } catch (err) {
    console.error("reversal failed:", err.statusCode, err.message);
    res.status(502).json({ error: err.message, status: err.statusCode });
  }
});

// Bonus, the other way out: capture the authorisation yourself, then /refunds works.
app.post("/api/captures", async (req, res) => {
  const { pspReference, amount, currency = "EUR" } = req.body || {};
  if (!pspReference || !amount) return res.status(400).json({ error: "pspReference and amount (minor units) are required" });
  try {
    const result = await checkoutApi().ModificationsApi.captureAuthorisedPayment(
      pspReference,
      { merchantAccount: MERCHANT_ACCOUNT, amount: { currency, value: Number(amount) }, reference: `capture-${pspReference}` },
      { idempotencyKey: randomUUID() },
    );
    console.log("capture requested", result.pspReference, result.status);
    res.json(result);
  } catch (err) {
    console.error("capture failed:", err.statusCode, err.message);
    res.status(502).json({ error: err.message, status: err.statusCode });
  }
});

// Bonus: standard webhook receiver. Verify HMAC with the SDK helper, dedupe, acknowledge.
app.post("/api/webhooks/notifications", (req, res) => {
  const key = (process.env.ADYEN_HMAC_KEY || "").trim();
  if (!key) return res.status(500).json({ error: "ADYEN_HMAC_KEY is not set" });
  const validator = new hmacValidator();
  for (const wrapper of req.body?.notificationItems || []) {
    const item = wrapper.NotificationRequestItem || {};
    // The SDK returns false on a bad signature but THROWS on a missing one (an unsigned
    // notification means the webhook in Customer Area has no HMAC key). Treat both as invalid,
    // say why, and keep answering 200 so Adyen's test button shows the real problem in our log.
    let valid = false;
    try {
      valid = validator.validateHMAC(item, key);
    } catch (err) {
      console.warn(`HMAC check threw for ${item.pspReference || "(no pspReference)"} ${item.eventCode || ""}: ${err.message}. ` +
        "If the message is 'Missing hmacSignature', the webhook in Customer Area has no HMAC key generated and saved.");
    }
    if (!valid) {
      console.warn(`HMAC failed for ${item.pspReference}; dropped`);
      continue;
    }
    const eventKey = `${item.pspReference}|${item.eventCode}`;
    if (seen.has(eventKey)) { console.log(`duplicate ${eventKey}; acknowledged`); continue; }
    seen.add(eventKey);
    const record = {
      receivedAt: new Date().toISOString(),
      eventCode: item.eventCode, success: item.success, pspReference: item.pspReference,
      merchantReference: item.merchantReference, amount: item.amount, paymentMethod: item.paymentMethod, reason: item.reason,
    };
    webhooks.push(record);
    const order = orders.get(item.merchantReference);
    if (order) { order.pspReference = item.pspReference; order.status = `${item.eventCode}:${item.success}`; }
    console.log("webhook", JSON.stringify(record));
  }
  res.type("text/plain").send("[accepted]");
});

app.get("/api/webhooks/received", (req, res) => res.json(webhooks));
app.get("/api/orders", (req, res) => res.json(Object.fromEntries(orders)));
app.get("/healthz", (req, res) => res.json({ ok: true }));

app.listen(PORT, () => console.log(`CoolBikesCo listening on http://localhost:${PORT}`));
