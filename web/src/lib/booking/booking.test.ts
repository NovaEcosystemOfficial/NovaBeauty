import { describe, expect, it } from "vitest";
import {
  isRateLimited,
  isValidSalonSlug,
  slotSegmentIds,
  validateBookingRequest
} from "./booking";

describe("public booking", () => {
  it("validates salon slugs", () => {
    expect(isValidSalonSlug("studio-bellezza-roma")).toBe(true);
    expect(isValidSalonSlug("Studio Bellezza")).toBe(false);
    expect(isValidSalonSlug("-studio")).toBe(false);
  });

  it("accepts a valid future booking and rejects honeypot spam", () => {
    const now = new Date(2026, 11, 28, 10);
    const input = {
      serviceId: "service-1",
      date: "2026-12-29",
      startMinutes: 10 * 60,
      customerName: "Giulia Rossi",
      customerPhone: "+39 333 123 4567",
      customerEmail: "giulia@example.com"
    };

    expect(validateBookingRequest(input, now)).toEqual([]);
    expect(validateBookingRequest({ ...input, website: "spam" }, now)).toContain("Richiesta non valida.");
    expect(validateBookingRequest({ ...input, date: "2026-12-27" }, now)).toContain("Scegli un orario futuro.");
  });

  it("creates overlapping 15 minute slot locks for concurrent booking protection", () => {
    expect(slotSegmentIds("2026-12-29", 10 * 60 + 10, 50)).toEqual([
      "2026-12-29_600",
      "2026-12-29_615",
      "2026-12-29_630",
      "2026-12-29_645"
    ]);
  });

  it("rate limits repeated requests", () => {
    const now = 1_000_000;
    expect(isRateLimited([now - 1000, now - 2000, now - 3000, now - 4000, now - 5000], now)).toBe(true);
    expect(isRateLimited([now - 11 * 60_000], now)).toBe(false);
  });
});
