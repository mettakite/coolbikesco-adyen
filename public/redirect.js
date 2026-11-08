// After a redirect payment method, Adyen sends the shopper to RETURN_URL with
// ?sessionId=...&redirectResult=... . Rebuild the checkout from the session id and hand
// redirectResult back so Adyen can finalize. The server learns the outcome from the webhook.
(async () => {
  const { AdyenCheckout } = window.AdyenWeb;
  const log = document.getElementById("log");
  const show = (v) => (log.textContent = typeof v === "string" ? v : JSON.stringify(v, null, 2));
  const cfg = window.CBC;
  if (!cfg.sessionId || !cfg.redirectResult) return show("Missing sessionId or redirectResult in the URL.");
  try {
    const checkout = await AdyenCheckout({
      environment: "test",
      clientKey: cfg.clientKey,
      session: { id: cfg.sessionId },
      onPaymentCompleted(result) { show({ event: "onPaymentCompleted", resultCode: result.resultCode }); },
      onPaymentFailed(result) { show({ event: "onPaymentFailed", resultCode: result.resultCode }); },
      onError(err) { show({ event: "onError", name: err.name, message: err.message }); },
    });
    checkout.submitDetails({ details: { redirectResult: cfg.redirectResult } });
  } catch (err) {
    show(`Could not finish: ${err.message}`);
  }
})();
