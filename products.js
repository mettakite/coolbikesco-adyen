// CoolBikesCo catalogue. Prices are in minor units (EUR cents) because that is what Adyen's
// amount.value expects; keeping them that way here avoids a conversion step at checkout.
export const PRODUCTS = [
  { id: "gravel-01", name: "Dijk Gravel", description: "Steel frame, 1x11, built for polder headwinds.", priceMinor: 129900, currency: "EUR" },
  { id: "city-02", name: "Gracht Stadsfiets", description: "Upright city bike, dynamo lights, double kickstand.", priceMinor: 64900, currency: "EUR" },
  { id: "cargo-03", name: "Bakfiets Compact", description: "Front-loading cargo bike, 80 kg payload.", priceMinor: 249900, currency: "EUR" },
];

export function findProduct(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

export function formatPrice(minor, currency = "EUR") {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency }).format(minor / 100);
}
