import { describe, expect, it } from "vitest";
import { PROVIDER_STATUS, mapProviderError } from "../src/provider";
import { harness, json, message, providerError, send } from "./helpers";

// The error codes in Cloudflare's Email Sending "Workers API" table, read on
// 5 December 2026 (page dated 30 November 2026):
// https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
const DOCUMENTED_CODES = [
  "E_VALIDATION_ERROR",
  "E_FIELD_MISSING",
  "E_TOO_MANY_RECIPIENTS",
  "E_TOO_MANY_ATTACHMENTS",
  "E_SENDER_NOT_VERIFIED",
  "E_SENDER_DOMAIN_NOT_AVAILABLE",
  "E_SENDER_DOMAIN_NOT_CONFIGURED",
  "E_EMAIL_SENDING_NOT_READY",
  "E_RECIPIENT_NOT_ALLOWED",
  "E_RECIPIENT_PLAN_RESTRICTED",
  "E_RECIPIENT_SUPPRESSED",
  "E_ACCOUNT_SUSPENDED",
  "E_CONTENT_TOO_LARGE",
  "E_DELIVERY_FAILED",
  "E_RATE_LIMIT_EXCEEDED",
  "E_DAILY_LIMIT_EXCEEDED",
  "E_INTERNAL_SERVER_ERROR",
  "E_HEADER_NOT_ALLOWED",
  "E_HEADER_USE_API_FIELD",
  "E_HEADER_VALUE_INVALID",
  "E_HEADER_VALUE_TOO_LONG",
  "E_HEADER_NAME_INVALID",
  "E_HEADERS_TOO_LARGE",
  "E_HEADERS_TOO_MANY",
];

describe("provider codes added to the documentation by 30 November 2026", () => {
  it("the status map covers exactly the documented codes", () => {
    expect(Object.keys(PROVIDER_STATUS).sort()).toEqual([...DOCUMENTED_CODES].sort());
  });

  it.each([
    // Sender domain with no Email Sending set up: a configuration refusal, like a domain not available.
    ["E_SENDER_DOMAIN_NOT_CONFIGURED", 424],
    // Onboarding not finished; Cloudflare says to retry later: temporary, like the internal error.
    ["E_EMAIL_SENDING_NOT_READY", 503],
    // The plan sends only to verified destinations: a refusal of the recipient, like a recipient not allowed.
    ["E_RECIPIENT_PLAN_RESTRICTED", 403],
  ])("%s maps to %i and keeps its code", async (code, status) => {
    const h = harness();
    h.binding.failWith = providerError(code, "refused");
    const res = await send(h, message());
    expect(res.status).toBe(status);
    expect(await json(res)).toMatchObject({ ok: false, error: "provider_error", provider_code: code });
  });

  it("their wording never turns them into sender_not_allowed", () => {
    for (const code of [
      "E_SENDER_DOMAIN_NOT_CONFIGURED",
      "E_EMAIL_SENDING_NOT_READY",
      "E_RECIPIENT_PLAN_RESTRICTED",
    ]) {
      expect(mapProviderError({ code, message: "sender not allowed" })).toMatchObject({
        error: "provider_error",
        providerCode: code,
      });
    }
  });
});
