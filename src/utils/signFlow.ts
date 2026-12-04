import {
  API,
  ApiError,
  type Challenge,
  exchangeCode,
  type ResourceType,
  type Role,
} from "@/utils/api";
import {
  CALLBACK_PATH,
  CHANNEL_NAME,
  checkCallbackMessage,
  randomToken,
  stepUpUrl,
} from "@/utils/stepUp";
import type { Attestation } from "@/utils/summary";

import type { TFunction } from "i18next";

export type SignFailure = "popup_blocked" | "cancelled" | "failed";

export class SignError extends Error {
  reason: SignFailure;
  constructor(reason: SignFailure) {
    super(reason);
    this.name = "SignError";
    this.reason = reason;
  }
}

const WAIT_MS = 5 * 60 * 1000;
/** After the popup closes, give a late callback message this long to arrive. */
const CLOSE_GRACE_MS = 1500;

/**
 * Open the blank popup. Call this synchronously in the click handler, before any `await`,
 * or the browser blocks it.
 */
export function openSignPopup(): Window | null {
  return window.open(
    "about:blank",
    "vg_care_sign",
    "popup=yes,width=520,height=720",
  );
}

function waitForCode(popup: Window, state: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    let closedTimer: number | undefined;
    const done = (finish: () => void) => {
      channel.close();
      window.clearInterval(poll);
      window.clearTimeout(timeout);
      window.clearTimeout(closedTimer);
      finish();
    };
    channel.onmessage = (event) => {
      const check = checkCallbackMessage(event.data, state);
      if (!check.ok && check.reason === "other") return;
      done(() =>
        check.ok ? resolve(check.code) : reject(new SignError("failed")),
      );
    };
    const poll = window.setInterval(() => {
      if (popup.closed && closedTimer === undefined) {
        closedTimer = window.setTimeout(
          () => done(() => reject(new SignError("cancelled"))),
          CLOSE_GRACE_MS,
        );
      }
    }, 500);
    const timeout = window.setTimeout(
      () => done(() => reject(new SignError("cancelled"))),
      WAIT_MS,
    );
  });
}

/**
 * Any step-up action: a server challenge, a fresh login at the IdP in `popup`, the code
 * exchange, then the id_token goes to the server once, to `complete`. The id_token lives
 * only in this function's locals.
 */
export async function withStepUp<T>(
  popup: Window | null,
  start: () => Promise<Challenge>,
  complete: (challengeId: string, idToken: string) => Promise<T>,
): Promise<T> {
  if (!popup) throw new SignError("popup_blocked");
  try {
    const [challenge, config] = await Promise.all([start(), API.ssoConfig()]);
    const request = {
      state: randomToken(),
      verifier: randomToken(48),
      nonce: challenge.nonce,
      acrValues: challenge.acr_values,
    };
    const url = await stepUpUrl(config, request, window.location.origin);
    const waiting = waitForCode(popup, request.state);
    popup.location.href = url;
    const code = await waiting;
    const idToken = await exchangeCode(
      config,
      code,
      request.verifier,
      window.location.origin + CALLBACK_PATH,
    );
    return await complete(challenge.challenge_id, idToken);
  } catch (error) {
    if (error instanceof SignError || error instanceof ApiError) throw error;
    throw new SignError("failed");
  } finally {
    if (!popup.closed) popup.close();
  }
}

/** Sign a record as author or co-signer. */
export function signWithStepUp(
  popup: Window | null,
  input: {
    resourceType: ResourceType;
    resourceId: string;
    role: Role;
    comment: string;
    expectedSha256: string;
  },
): Promise<Attestation> {
  return withStepUp(
    popup,
    () =>
      API.challenge({
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        role: input.role,
        expected_sha256: input.expectedSha256,
      }),
    (challenge_id, id_token) =>
      API.sign({ challenge_id, id_token, comment: input.comment }),
  );
}

/** The message for a failed step-up action. */
export function stepUpError(t: TFunction, e: unknown): string {
  if (e instanceof SignError) return t(`sign__error_${e.reason}`);
  if (e instanceof ApiError)
    return t(`sign__error_http_${e.status}`, t("sign__error_failed"));
  return t("sign__error_failed");
}
