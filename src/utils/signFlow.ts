import {
  API,
  ApiError,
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
 * The whole step-up signature: server challenge, fresh login at the IdP in `popup`,
 * code exchange, then the id_token goes to the server once. The id_token lives only in
 * this function's locals.
 */
export async function signWithStepUp(
  popup: Window | null,
  input: {
    resourceType: ResourceType;
    resourceId: string;
    role: Role;
    comment: string;
  },
): Promise<Attestation> {
  if (!popup) throw new SignError("popup_blocked");
  try {
    const [challenge, config] = await Promise.all([
      API.challenge({
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        role: input.role,
      }),
      API.ssoConfig(),
    ]);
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
    return await API.sign({
      challenge_id: challenge.challenge_id,
      id_token: idToken,
      comment: input.comment,
    });
  } catch (error) {
    if (error instanceof SignError || error instanceof ApiError) throw error;
    throw new SignError("failed");
  } finally {
    if (!popup.closed) popup.close();
  }
}
