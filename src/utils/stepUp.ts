/**
 * Step-up re-authentication helpers: authorization-code + PKCE (RFC 7636) against a public
 * client, forced to a fresh login. Pure functions over Web Crypto, so they run in the
 * browser and under `node --test`.
 *
 * Minimal copy of vg_care_sso_fe's PKCE helpers: a plugin is a separate build and cannot
 * import another plugin.
 */

export interface SsoConfig {
  enabled: boolean;
  client_id?: string;
  scope?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
}

/** Path the IdP sends the popup back to. Must be a redirect URI of the client. */
export const CALLBACK_PATH = "/sign/callback";
/** The callback page tells the opener the result over this same-origin channel. */
export const CHANNEL_NAME = "vg_care_sign";

export function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function randomToken(byteLength = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64Url(new Uint8Array(digest));
}

export interface StepUpRequest {
  state: string;
  verifier: string;
  /** The server's challenge nonce: the IdP echoes it in the id_token. */
  nonce: string;
  /** The `acr` the server requires (its challenge's `acr_values`); empty for none. */
  acrValues?: string;
}

/**
 * Authorize URL for the step-up. With `acrValues`, the IdP asks only for what that level adds
 * (in Keycloak, the authenticator-app code, every time) and reuses the sign-in password.
 * Without it, it forces a whole fresh login (`prompt=login`, `max_age=0`).
 */
export async function stepUpUrl(
  config: SsoConfig,
  request: StepUpRequest,
  origin: string,
): Promise<string> {
  if (!config.authorization_endpoint || !config.client_id) {
    throw new Error("SSO is not configured");
  }
  const url = new URL(config.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.client_id,
    redirect_uri: origin + CALLBACK_PATH,
    scope: "openid",
    state: request.state,
    nonce: request.nonce,
    code_challenge: await codeChallenge(request.verifier),
    code_challenge_method: "S256",
    ...(request.acrValues
      ? { acr_values: request.acrValues }
      : { prompt: "login", max_age: "0" }),
  }).toString();
  return url.toString();
}

export type CallbackCheck =
  | { ok: true; code: string }
  | {
      ok: false;
      reason: "other" | "provider_error" | "no_code";
    };

/**
 * Reads what the callback page forwarded (its query string). `other` means the message was
 * not ours (or for another attempt) and should be ignored; every other failure ends the attempt.
 */
export function checkCallbackMessage(
  data: unknown,
  expectedState: string,
): CallbackCheck {
  if (
    !data ||
    typeof data !== "object" ||
    (data as { type?: unknown }).type !== CHANNEL_NAME ||
    typeof (data as { search?: unknown }).search !== "string"
  ) {
    return { ok: false, reason: "other" };
  }
  const params = new URLSearchParams((data as { search: string }).search);
  // Another tab's sign-in on the same channel: not ours, so not a failure of ours.
  if (params.get("state") !== expectedState) {
    return { ok: false, reason: "other" };
  }
  if (params.get("error")) return { ok: false, reason: "provider_error" };
  const code = params.get("code");
  return code ? { ok: true, code } : { ok: false, reason: "no_code" };
}
