# Friction log: CoolBikesCo on Adyen

Third pass at Adyen's platform; first with the official Node SDK. Two earlier integrations
(raw HTTP, Python and Node) are at github.com/mettakite. Times are Pacific. The clock runs
from opening the docs, not the editor.

Legend: **D** docs/API friction · **AI** where the assistant read the spec right or wrong · **+** pleasant surprise

| Time | Type | What happened |
| --- | --- | --- |
| 17:09 | — | Start. Logged into Customer Area (company Mettakite, merchant accounts MettakiteECOM and MettakitePOS). Repo created. |
| 17:12 | D | Sessions-flow page: Node SDK snippet is clear (`Client`, `Config`, `CheckoutAPI`, `PaymentsApi.sessions`). Required fields are marked: `merchantAccount`, `amount`, `returnUrl`, `reference`. `countryCode` not marked required but needed unless `locale` is set client-side; that rule is in a sentence, not the table. |
| 17:13 | D | Drop-in CDN snippet uses a `VERSION` placeholder; the page never says which version to pin. Took the version from a previous build (6.46.0). A first-timer would have to go find it. |
| 17:15 | D | Could not find the Node SDK's webhook HMAC helper in the docs or in Adyen's "developer's guide to HMAC validation" (that one shows Java only). Plan: read it off the installed package. |
| 17:31 | D / AI | First run: `SyntaxError: Named export 'CheckoutAPI' not found`. The SDK is CommonJS and the docs show `require()` only; an ESM project (`"type": "module"`, the default for a new Node app in 2026) has to default-import and destructure. The AI wrote the named import from the docs' shape; the docs didn't warn. Five minutes. |
| 17:33 | D | SDK type definitions: `hmacValidator` is exported lowercase and has both `validateHMAC(item, key)` and `validateHMACSignature(key, signature, data)`, with a deprecation note that reads "use validateHMACSignature with correct parameter order" on a *different* method. Confusing to read; `validateHMAC(item, key)` is the one for standard webhooks. |
| 17:40 | D | Customer Area, API credentials: 3 clicks to an existing credential, 4 to create one. Created `coolbikesco` fresh rather than reuse October's. |
| 17:44 | + / D | The page now says it: "Please click on 'Save changes' to store and enable the newly generated API Key." In October I logged this as undocumented. Either it was added since, or I missed it; either way it's two lines inside the fourth section of a long form, after the key is already in your clipboard. |
| 17:46 | D | Allowed origins: "mandatory to add at least one when using a client key." Nothing on the page or in the linked article says the origin includes the port, so `http://localhost` and `http://localhost:8082` are different origins. That was the NetworkError in October. |
| 17:48 | D | Not every section links to a help article. Client settings → client-side-authentication, Permissions → roles, Accounts → account-structure. The linked articles explain the concept; none has a "which one do I choose" section for the choices the form presents (API key vs Basic auth, client key vs origin key, which roles). In my previous work each dashboard-linked article carried a short "choose X if you're building…, choose Y if…" block. |
| 17:50 | D | Roles default to 8/8 ACCOUNT, 2/2 POS, 5/6 UNCATEGORIZED. No hint which role a Checkout session or a refund needs. (Kwok's article showed a 401 from exactly this on an API Explorer snippet.) |
| 17:54 | + | Session created on the first try with the new credential: `reference`, `id` back in under a second. Drop-in rendered card fields. |
| 17:55 | AI | Drop-in came up in Dutch. The assistant had set `shopperLocale: "nl-NL"` on the session and `locale: "nl-NL"` on Drop-in because the shop is Dutch, and didn't say so. I read it as broken. A silent, reasonable default cost a minute and a moment of doubt. Switched the demo to `en-US`; a real CoolBikesCo ships `nl-NL`. |
| 17:57 | AI / D | The assistant gave me a test card from memory (`4111 1111 1111 1111`, CVC 737). **Refused.** Drop-in showed the shopper "Er is een onbekende fout opgetreden" and the page got `resultCode: Refused` with no reason. Nothing on screen or in the server log says why. Took the card number from Adyen's test-cards page instead: **Authorised** on the first try. Two findings: (1) AI-recalled test data is not test data; the numbers have to come from the page, every time. (2) A refused test payment is a dead end for the developer unless they already know the Customer Area API logs exist. The checkout guide doesn't point there. Card Number that worked (`4111 1111 4555 1142 `, CVC 737, Exp Date: 03/30) |
| 17:59 | — | **Definition of done 2 complete:** product → checkout → payment methods → card → Authorised. About 50 minutes from opening the docs. |
| 18:05 | D | Payments → Payment list → Payment details: 3 clicks. Authorised payment found by merchant reference `cbc-3dc733b20618`, PSP reference `H2C6HXGDWSCQ3BV5`, EUR 649.00, Visa 411111****1142, audit user is the new `ws_042842` credential. "Refund payment" button is greyed out (not captured yet; see refund bonus). |
| 18:07 | + / AI | The refused payment's details show **Acquirer response: Refused (DECLINED Expiry Incorrect)**. So the card number the assistant gave was valid; its instruction "any future expiry" was wrong. The test-cards page gives a specific expiry. Drop-in told the shopper "unknown error"; the page got `Refused`; the reason existed only here, three clicks in, under a field named for the acquirer. |
| 18:10 | D | Developers → API logs → Log details: 3 clicks. Both `/v71/sessions` calls show `201 Created` and look identical. **The refused payment attempt is not in the API log at all**, because Drop-in made the payment call, not my server. A developer who goes to "API logs" to debug a refusal finds nothing wrong there; the answer is under Payments. Nothing in either screen points to the other. |
| 18:12 | + | Log details are good once you're there: request and response headers, `idempotency-key` echoed back, `adyen-library-name` and `adyen-library-version: 30.1.0` recorded per call. Adyen can see every merchant's SDK version; that's the data behind Kwok's "183 versions." |
| 18:13 | D | Docs links from these screens: Payment details links to payments-lifecycle, capture, and raw-acquirer-responses; Log details links only to the TLS page (from Cipher suite). No link from a refused payment to "why was this refused" or to the test-cards page. |
| 18:15 | — | **Definition of done 3 complete.** All three done items in about 65 minutes. Screenshots taken (slow machine ate most of the time). |
| 18:17 | D | Webhooks page: reconfiguring October's webhook, I copied the webhook ID thinking it was the HMAC key. The two look alike on the page. Made a new webhook instead. Event types are individual checkboxes; no select all / none. |
| 18:20 | D / AI | Test configuration: "The server did not respond with HTTP 2XX." Server log: a stack trace through Express. Cause: the new webhook had no HMAC key generated, so the test notification was unsigned, and the SDK's `validateHMAC` **throws** `Missing hmacSignature` instead of returning false. My handler (AI-written from the type signature, which says `: boolean`) had no guard, so Express answered 500. Four surfaces, none said "generate an HMAC key": the webhook form, the test button's error, the SDK's return type, the docs. Fifteen minutes. Fix: try/catch, keep answering 200, log the reason. |
| 18:23 | D | Confirmed: **Test configuration works before you save the webhook**, and sends an unsigned notification. So the sequence "generate HMAC key → click Test → see 'did not respond with 2XX'" is the natural one and it fails every time. After Save: signed, verified by the SDK, recorded at `/api/webhooks/received` (`AUTHORISATION`, `testMerchantRef1`, EUR 101.00, visa). Same trap as the API key page, one screen over. |
| 18:24 | — | **Bonus 1 complete:** webhook over cloudflared, HMAC verified with the SDK helper, deduped on (pspReference, eventCode). About 75 minutes in. |
| 18:27 | + | Real payment → `AUTHORISATION` webhook for `cbc-74a7832dbd34` arrived about 20 seconds after Authorised, signed, verified by the SDK. |
| 18:28 | D | The same pspReference arrived twice: once `HMAC failed; dropped`, once accepted. October's webhook had been pointed at the same tunnel URL with its old key, so two webhooks delivered the same event. HMAC did its job. Nothing in Customer Area shows that two webhooks share a URL. |
| 18:31 | D | **Refund:** `POST /payments/{psp}/refunds` returned 2xx, `status: "received"`, a new pspReference. Three and a half minutes later the `REFUND` webhook: `success: false`, `reason: "Transaction hasn't been captured, refund not possible."` The request was correct. The payment wasn't captured. The synchronous response can't tell you; only the webhook can. A shop without webhooks tells the shopper "refund requested" and never finds out. |
| 18:33 | D | The brief's bonus says "request a refund." It depends on the account's capture delay, which nothing in the brief, the checkout guide, or the refund response mentions. Adyen's answer for "I don't know if it's captured" is `/reversals` (SDK: `refundOrCancelPayment`); added that, and a manual capture, as endpoints. |
| 18:36 | D | **Capture delay on MettakiteECOM is 3 days.** So on this account every `/refunds` request fails for 72 hours after authorisation. The brief's bonus, the refund docs path, the sync response, and the greyed-out "Refund payment" button in Customer Area (no tooltip) all leave the developer to discover this from a webhook. |
| 18:37 | + / D | `/reversals` (SDK `refundOrCancelPayment`): `received`, then a webhook with `success: true`. The event is named **`CANCEL_OR_REFUND`**, not `CANCELLATION` or `REFUND`; a handler that switches on the two obvious names misses it. |
| 18:41 | + | The long way works: new payment → `AUTHORISATION` (20 s) → manual `/captures` → `CAPTURE` webhook (about 3 min) → `/refunds` accepted. Waiting on the `REFUND` webhook. |
| 18:42 | AI | The assistant's first refund endpoint called `refundCapturedPayment` because that's what the brief said ("request a refund") and what the SDK names it. It never raised capture state. Neither did I. The SDK method name contains the precondition ("Captured") and we both read past it. |
| 18:44 | D | **Second refund, after a manual capture: `REFUND` `success: false`, reason "Insufficient in-process funds on account."** A new test account has no settled balance to refund from. So on a default test account `/refunds` fails first for capture, then for funds, and the only modification that returns `success: true` is `/reversals` on an uncaptured authorisation. The bonus "request a refund" cannot pass on this account as written. Every signal that says so is a webhook, minutes later. |
| 18:46 | D | iDEAL was not enabled on the merchant account. Payments → Payment methods → request iDEAL; a confirmation said it could take a day; a refresh showed Active immediately. Nothing on that page or in the checkout guide says Drop-in shows only the methods enabled here. The brief asks "can the shopper pay with iDEAL?"; on a fresh account the answer is no until you find this screen. |
| 18:49 | D | iDEAL in test redirects to the real hosted iDEAL page (ext.pay.ideal.nl, Wero branding, QR code, "Scan with your banking app to pay"). Nothing on it says test. A first-timer would reasonably stop here and ask whether real money is about to move. The checkout guide's iDEAL testing instructions aren't linked from Drop-in or from the Payment methods page. |
| 18:52 | D | iDEAL test path: hosted iDEAL page → "Select your bank" → chose "Adyen" → "Adyen Demo Platform" → a demo bank ("moneyapp", on a netlify.app domain) that opened a **passkey / QR sign-in modal** over the Authorize button. Nothing in the docs path prepared me for the bank picker, the demo bank's name, or the passkey prompt. Cancel the modal, then Authorize. |
| 18:53 | D | The two attempts I backed out of each produced an **`OFFER_CLOSED`** webhook (`success: true`, `paymentMethod: ideal`). Third event name tonight that a handler has to know about (`CANCEL_OR_REFUND`, `OFFER_CLOSED`, plus the ones you'd expect). A developer filtering on AUTHORISATION never sees that the shopper abandoned. |
| 18:55 | D | Cancelling the passkey modal and clicking Authorize re-opened the modal; three browsers, same loop. Blocked. |
| 18:58 | D / + | Found the answer three hops away (help.adyen.com → redirect → test-cards-and-credentials → alternative payment methods): choose issuer **TESTNL2A**, then pick Success / Cancellation / Expiration / Failure. "Adyen → Adyen Demo Platform," the issuer with Adyen's name on it, is a passkey demo bank, not the test simulator. Same page: *"The iDEAL \| Wero test environment is unreliable and may not always work to test your changes"*; it recommends live penny tests. The checkout guide, Drop-in, and the Payment methods page don't link to this. Ten minutes lost to picking the obvious-looking bank. |
| 18:59 | D | Bank list is alphabetical. "Adyen" sits near the top and looks like the obvious test choice; **TESTNL2A** is far down under T. The test issuer's name gives no hint it's the one you want. |
| 19:01 | + | TESTNL2A → Success → back on `/redirect` with `sessionId` and `redirectResult` → `onPaymentCompleted: Authorised` → `AUTHORISATION` webhook with `paymentMethod: "ideal"` about 10 seconds later. **Bonus 3 complete.** |
| 19:01 | — | **Stop.** About 1 h 52 m from opening the docs. Three done items, three bonuses attempted; refund proven to fail twice on this account (capture delay, then no funds), reversal and capture paths working. |

## Tally

| Item | Result | Time to first success |
| --- | --- | --- |
| Product list, click to select | Done | 25 min (with scaffold) |
| Payment methods + card checkout | Done, Authorised | ~50 min (one refusal from an AI-supplied expiry) |
| Customer Area: transaction + API logs | Done | ~65 min |
| Bonus: webhook over public internet | Done, HMAC verified by SDK | ~95 min (15 min lost to unsigned test before save) |
| Bonus: refund by request | **Cannot succeed on this account.** Refund fails for capture (3-day delay), then for funds. `/reversals` succeeds; manual `/captures` works. | — |
| Bonus: iDEAL | Done, Authorised via redirect | ~112 min (10 min lost to the wrong test bank) |

**Counts:** 43 entries: 

- 30 docs and platform friction
    - Silent locale
    - Wrong expiry instruction
    - No guard on a throwing SDK method
- 9 pleasant surprises
- 6 involving the AI

**Event names a handler learned tonight:** 
- `AUTHORISATION`
- `CAPTURE`
- `REFUND` (success false, twice)
- `CANCEL_OR_REFUND`
- `OFFER_CLOSED`
