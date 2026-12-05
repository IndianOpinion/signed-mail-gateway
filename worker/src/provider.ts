/**
 * Mapping of Cloudflare Email Sending binding errors to gateway replies.
 *
 * Codes are the 24 published for the Workers binding, pinned to the
 * documentation as read on 11 November 2026, checked again on 13 November
 * 2026, and read again on 5 December 2026 (page dated 30 November 2026),
 * which added `E_SENDER_DOMAIN_NOT_CONFIGURED`, `E_EMAIL_SENDING_NOT_READY`
 * and `E_RECIPIENT_PLAN_RESTRICTED` (Email Service, "Workers API", error codes):
 * https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
 *
 * Read again on 4 December 2026: `E_SENDER_NOT_VERIFIED` is documented as
 * "Sender address not allowed", and the "Send bindings" page says a send
 * from an address outside `allowed_sender_addresses` fails with it:
 * https://developers.cloudflare.com/email-service/configuration/send-bindings/
 *
 * `E_SEND_FAILED` and `E_UNKNOWN` are this gateway's own codes, used when the
 * binding gives no code or one that is not safe to echo. They are not
 * Cloudflare codes.
 */

export const DAILY_LIMIT_CODE = "E_DAILY_LIMIT_EXCEEDED";
export const SEND_FAILED_CODE = "E_SEND_FAILED";
export const UNKNOWN_CODE = "E_UNKNOWN";
export const MAX_PROVIDER_MESSAGE = 300;

/** Published code to HTTP status. Codes not listed give 502. */
export const PROVIDER_STATUS: Readonly<Record<string, number>> = {
  E_VALIDATION_ERROR: 400,
  E_FIELD_MISSING: 400,
  E_TOO_MANY_RECIPIENTS: 400,
  E_TOO_MANY_ATTACHMENTS: 400,
  E_HEADER_NOT_ALLOWED: 400,
  E_HEADER_USE_API_FIELD: 400,
  E_HEADER_VALUE_INVALID: 400,
  E_HEADER_VALUE_TOO_LONG: 400,
  E_HEADER_NAME_INVALID: 400,
  E_HEADERS_TOO_LARGE: 400,
  E_HEADERS_TOO_MANY: 400,
  E_RECIPIENT_NOT_ALLOWED: 403,
  // Account plan sends only to verified destination addresses. Not the message's fault.
  E_RECIPIENT_PLAN_RESTRICTED: 403,
  E_CONTENT_TOO_LARGE: 413,
  E_RECIPIENT_SUPPRESSED: 422,
  E_SENDER_NOT_VERIFIED: 403,
  E_SENDER_DOMAIN_NOT_AVAILABLE: 424,
  // The sender domain's account or zone has no Email Sending set up.
  E_SENDER_DOMAIN_NOT_CONFIGURED: 424,
  E_ACCOUNT_SUSPENDED: 424,
  E_RATE_LIMIT_EXCEEDED: 429,
  E_DAILY_LIMIT_EXCEEDED: 429,
  E_DELIVERY_FAILED: 502,
  E_INTERNAL_SERVER_ERROR: 503,
  // Domain onboarding has not finished; the documentation says to retry later.
  E_EMAIL_SENDING_NOT_READY: 503,
};

export interface ProviderFailure {
  status: number;
  error: "provider_error" | "sender_not_allowed";
  providerCode: string;
  message: string;
}

// Anything shaped like local@domain. Deliberately loose: masking too much is
// harmless, leaking an address is not.
const ADDRESS_LIKE = /[^\s<>"'(),;:[\]]+@[^\s<>"'(),;:[\]]+/g;

/** Replaces anything that looks like an address with `[address]`, at any length. */
export function maskAddresses(message: string): string {
  return message.replace(ADDRESS_LIKE, "[address]");
}

/** Replaces anything that looks like an address with `[address]` and cuts to 300 characters. */
export function maskProviderMessage(message: string): string {
  return Array.from(maskAddresses(message)).slice(0, MAX_PROVIDER_MESSAGE).join("");
}

function isDailyLimit(code: string, message: string): boolean {
  return (
    code === DAILY_LIMIT_CODE ||
    /QUOTA/i.test(code) ||
    /DAILY/i.test(code) ||
    /quota/i.test(message) ||
    /daily\s+(sending\s+)?limit/i.test(message)
  );
}

// The published code for a From the binding does not allow.
export const SENDER_NOT_ALLOWED_CODE = "E_SENDER_NOT_VERIFIED";

// Codes whose meaning is documented and specific. Their wording never turns
// them into `sender_not_allowed`.
const SPECIFIC_CODES = new Set(
  Object.keys(PROVIDER_STATUS).filter(
    (code) => code !== "E_VALIDATION_ERROR" && code !== SENDER_NOT_ALLOWED_CODE,
  ),
);

// A From the binding does not allow is reported as `sender_not_allowed`. The
// published code for it is `E_SENDER_NOT_VERIFIED`. The wording rules below
// stay as a fallback for an error that says so with no code, the generic
// validation code, or a code not on the published list, or in a code of its
// own that names it. Every other refusal stays a `provider_error`.
function isSenderNotAllowed(code: string, message: string): boolean {
  if (code === SENDER_NOT_ALLOWED_CODE) {
    return true;
  }
  if (SPECIFIC_CODES.has(code)) {
    return false;
  }
  // The binding's own code saying so counts too, if Cloudflare ever adds one.
  if (/^E_SENDER_NOT_(ALLOWED|PERMITTED|AUTHORI[SZ]ED)$/.test(code)) {
    return true;
  }
  // `message` is the address-masked text at full length (not the 300-character
  // reply), so an address (dots and all) is one token and cannot cut the phrase
  // short, and wording late in a long message still counts. The local
  // `wrangler dev` simulator refuses a From outside `allowed_sender_addresses`
  // with exactly "email from <address> not allowed" (no code); only that whole
  // form matches, so a broader sentence that starts "email from" stays a
  // provider_error. Its recipient refusal, "email to <address> not allowed",
  // does not match.
  return (
    /allowed_sender_addresses/i.test(message) ||
    /\bsender\b[^.]{0,60}\bnot\s+(allowed|permitted|authori[sz]ed)\b/i.test(message) ||
    /^\s*email from \[address\] not allowed\.?\s*$/i.test(message)
  );
}

/** Reads `code` and `message` from whatever the binding threw. */
export function mapProviderError(err: unknown): ProviderFailure {
  let rawCode = "";
  let rawMessage = "";
  if (typeof err === "object" && err !== null) {
    const record = err as { code?: unknown; message?: unknown };
    if (typeof record.code === "string") {
      rawCode = record.code.trim();
    }
    if (typeof record.message === "string") {
      rawMessage = record.message;
    }
  } else if (typeof err === "string") {
    rawMessage = err;
  }
  const message = maskProviderMessage(rawMessage);

  if (isDailyLimit(rawCode, rawMessage)) {
    return { status: 429, error: "provider_error", providerCode: DAILY_LIMIT_CODE, message };
  }
  if (isSenderNotAllowed(rawCode, maskAddresses(rawMessage))) {
    return {
      status: 403,
      error: "sender_not_allowed",
      providerCode:
        rawCode === "" ? SEND_FAILED_CODE : /^[A-Za-z0-9_]{1,64}$/.test(rawCode) ? rawCode : UNKNOWN_CODE,
      message,
    };
  }
  if (rawCode === "") {
    return { status: 502, error: "provider_error", providerCode: SEND_FAILED_CODE, message };
  }
  if (!/^[A-Za-z0-9_]{1,64}$/.test(rawCode)) {
    return { status: 502, error: "provider_error", providerCode: UNKNOWN_CODE, message };
  }
  return { status: PROVIDER_STATUS[rawCode] ?? 502, error: "provider_error", providerCode: rawCode, message };
}
