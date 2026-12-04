import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CHANNEL_NAME,
  checkCallbackMessage,
  codeChallenge,
  stepUpUrl,
} from "./stepUp.ts";
import { nextAction, summarize, type AttestationList } from "./summary.ts";

const config = {
  enabled: true,
  client_id: "care",
  authorization_endpoint: "http://sso.test/auth",
  token_endpoint: "http://sso.test/token",
};

test("code challenge matches the RFC 7636 appendix B example", async () => {
  assert.equal(
    await codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("step-up URL forces a fresh login and carries the server nonce", async () => {
  const url = new URL(
    await stepUpUrl(
      config,
      { state: "s", verifier: "v".repeat(43), nonce: "server-nonce" },
      "http://localhost:4000",
    ),
  );
  const p = url.searchParams;
  assert.equal(p.get("prompt"), "login");
  assert.equal(p.get("max_age"), "0");
  assert.equal(p.get("nonce"), "server-nonce");
  assert.equal(p.get("state"), "s");
  assert.equal(p.get("code_challenge_method"), "S256");
  assert.equal(p.get("redirect_uri"), "http://localhost:4000/sign/callback");
  assert.equal(p.get("client_id"), "care");
});

test("step-up URL asks for the required level instead of a whole new login", async () => {
  const p = new URL(
    await stepUpUrl(
      config,
      {
        state: "s",
        verifier: "v".repeat(43),
        nonce: "n",
        acrValues: "signing",
      },
      "http://localhost:4000",
    ),
  ).searchParams;
  assert.equal(p.get("acr_values"), "signing");
  assert.equal(p.get("prompt"), null);
  assert.equal(p.get("max_age"), null);
});

test("step-up URL needs a configured provider", async () => {
  await assert.rejects(
    stepUpUrl(
      { enabled: true },
      { state: "s", verifier: "v", nonce: "n" },
      "o",
    ),
  );
});

test("callback message: accepts the matching state", () => {
  const msg = { type: CHANNEL_NAME, search: "?code=abc&state=s1" };
  assert.deepEqual(checkCallbackMessage(msg, "s1"), { ok: true, code: "abc" });
});

test("callback message: ignores a foreign state; rejects a provider error, a missing code", () => {
  const wrong = { type: CHANNEL_NAME, search: "?code=abc&state=other" };
  // A foreign state (another tab's attempt) is ignored, not a failure.
  assert.deepEqual(checkCallbackMessage(wrong, "s1"), {
    ok: false,
    reason: "other",
  });
  const err = { type: CHANNEL_NAME, search: "?error=access_denied&state=s1" };
  assert.equal(checkCallbackMessage(err, "s1").ok, false);
  const none = { type: CHANNEL_NAME, search: "?state=s1" };
  assert.deepEqual(checkCallbackMessage(none, "s1"), {
    ok: false,
    reason: "no_code",
  });
});

test("callback message: foreign messages are ignored", () => {
  for (const data of [null, "x", {}, { type: "other", search: "?code=1" }]) {
    assert.deepEqual(checkCallbackMessage(data, "s"), {
      ok: false,
      reason: "other",
    });
  }
});

const att = (role: "author" | "cosigner", valid = true) => ({
  id: role,
  role,
  signer: "u",
  signer_display: "Dr X",
  signed_at: "2026-12-04T10:32:00Z",
  content_sha256: "h",
  status: "signed" as const,
  comment: "",
  valid,
  voided_at: null,
  void_reason: "",
  can_void: false,
});

const list = (over: Partial<AttestationList>): AttestationList => ({
  locked: false,
  cosign_expected: true,
  can_sign: true,
  can_cosign: false,
  author_is_me: false,
  can_addendum: true,
  content_sha256: "h",
  results: [],
  ...over,
});

test("summary and next action across the signing life cycle", () => {
  assert.equal(nextAction(list({})), "sign");
  assert.equal(nextAction(list({ can_sign: false })), null);

  const authored = list({ results: [att("author")] });
  assert.equal(summarize(authored).awaitingCosign, true);
  assert.equal(nextAction(authored), null);
  assert.equal(nextAction({ ...authored, can_cosign: true }), "cosign");

  const done = list({
    can_cosign: true,
    results: [att("author"), att("cosigner")],
  });
  assert.equal(summarize(done).awaitingCosign, false);
  assert.equal(nextAction(done), null);

  // The author never sees Co-sign for their own record.
  assert.equal(
    nextAction({ ...authored, can_cosign: true, author_is_me: true }),
    null,
  );

  const noCosign = list({
    cosign_expected: false,
    can_cosign: true,
    results: [att("author")],
  });
  assert.equal(summarize(noCosign).awaitingCosign, false);
  assert.equal(nextAction(noCosign), null);
});

test("a changed record is flagged", () => {
  assert.equal(
    summarize(list({ results: [att("author", false)] })).hasInvalid,
    true,
  );
  assert.equal(summarize(list({ results: [att("author")] })).hasInvalid, false);
});
