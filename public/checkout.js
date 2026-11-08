// Sessions flow, browser side:
// 1. POST /api/sessions with the product id -> { id, sessionData }
// 2. AdyenCheckout({ session, clientKey, ... }) then new Dropin(checkout).mount('#dropin')
// Drop-in lists the payment methods for the session and collects the card inside Adyen's iframe.
(async () => {
  const { AdyenCheckout, Dropin } = window.AdyenWeb;
  const sessionLog = document.getElementById("session-log");
  const resultLog = document.getElementById("result-log");
  const show = (el, v) => (el.textContent = typeof v === "string" ? v : JSON.stringify(v, null, 2));

  let session;
  try {
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: window.CBC.productId }),
    });
    session = await res.json();
    if (!res.ok) throw new Error(session.error || `HTTP ${res.status}`);
    show(sessionLog, { reference: session.reference, id: session.id });
  } catch (err) {
    show(sessionLog, `Session failed: ${err.message}`);
    return;
  }

  try {
    const checkout = await AdyenCheckout({
      environment: "test",
      clientKey: window.CBC.clientKey,
      session: { id: session.id, sessionData: session.sessionData },
      // A real CoolBikesCo ships locale "nl-NL". en-US for the demo so the panel can read it.
      locale: "en-US",
      countryCode: "NL",
      onPaymentCompleted(result) {
        show(resultLog, { event: "onPaymentCompleted", resultCode: result.resultCode, sessionResult: result.sessionResult });
      },
      onPaymentFailed(result) {
        show(resultLog, { event: "onPaymentFailed", resultCode: result.resultCode });
      },
      onError(err) {
        show(resultLog, { event: "onError", name: err.name, message: err.message });
      },
    });
    new Dropin(checkout).mount("#dropin");
  } catch (err) {
    show(resultLog, `Drop-in failed: ${err.message}`);
  }
})();
