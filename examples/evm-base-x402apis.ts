/**
 * Live Base Mainnet (eip155:8453) x402 v2 client example using @faremeter/fetch.
 *
 * Calls x402apis.dev production endpoints (USDC on Base Mainnet):
 *   - domain  : GET  /v1/domain-trust?domain=stripe.com  ($0.01)
 *   - sec     : GET  /v1/sec-snapshot?ticker=AAPL        ($0.02)
 *   - dossier : POST /v1/company-dossier                 ($0.025)
 *
 * Usage:
 *   pnpm dlx tsx examples/evm-base-x402apis.ts
 *   EVM_PRIVATE_KEY=0x... pnpm dlx tsx examples/evm-base-x402apis.ts domain
 */

import { wrap } from "@faremeter/fetch";
import { createPaymentHandler } from "@faremeter/payment-evm/exact";
import { createLocalWallet } from "@faremeter/wallet-evm";

const BASE_URL = "https://x402apis.dev";
const target = (process.argv[2] ?? "domain") as "domain" | "sec" | "dossier";

function buildRequest(kind: "domain" | "sec" | "dossier"): { url: string; init: RequestInit } {
  switch (kind) {
    case "sec":
      return { url: `${BASE_URL}/v1/sec-snapshot?ticker=AAPL`, init: { method: "GET" } };
    case "dossier":
      return {
        url: `${BASE_URL}/v1/company-dossier`,
        init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain: "stripe.com" }) },
      };
    case "domain":
    default:
      return { url: `${BASE_URL}/v1/domain-trust?domain=stripe.com`, init: { method: "GET" } };
  }
}

async function main() {
  const { url, init } = buildRequest(target);
  const privateKey = process.env.EVM_PRIVATE_KEY as `0x${string}` | undefined;

  if (!privateKey) {
    console.log("EVM_PRIVATE_KEY not set — running zero-cost x402 preflight check.\n");
    const discovery = await fetch(`${BASE_URL}/.well-known/x402`);
    console.log("Discovery status:", discovery.status);
    const probe = await fetch(url, init);
    console.log("Probe URL:", url, "| Status:", probe.status, "| PAYMENT-REQUIRED:", probe.headers.has("payment-required"));
    console.log(await probe.text());
    return;
  }

  const wallet = await createLocalWallet({ chain: "base", privateKey });
  const paymentHandler = createPaymentHandler(wallet);
  const fetchWithPayment = wrap(fetch, { handlers: [paymentHandler] });

  const response = await fetchWithPayment(url, init);
  if (!response.ok) throw new Error(`Request failed (${response.status}): ${await response.text()}`);

  console.log("Endpoint:", url);
  console.log("X-Delivery-Receipt-SHA256:", response.headers.get("x-delivery-receipt-sha256") ?? "n/a");
  console.log(JSON.stringify(await response.json(), null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
