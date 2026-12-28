import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyStripeSignature } from "./webhook";

describe("subscription webhook", () => {
  it("accepts a valid Stripe signature and rejects tampering", () => {
    const payload = JSON.stringify({ type: "customer.subscription.updated" });
    const timestamp = 1_800_000_000;
    const secret = "whsec_test";
    const signature = createHmac("sha256", secret)
      .update(`${timestamp}.${payload}`)
      .digest("hex");
    const header = `t=${timestamp},v1=${signature}`;

    expect(verifyStripeSignature(payload, header, secret, timestamp)).toBe(true);
    expect(verifyStripeSignature(`${payload} `, header, secret, timestamp)).toBe(false);
    expect(verifyStripeSignature(payload, header, secret, timestamp + 301)).toBe(false);
  });
});
