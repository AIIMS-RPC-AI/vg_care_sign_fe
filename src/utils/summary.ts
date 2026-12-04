export interface Attestation {
  id: string;
  role: "author" | "cosigner";
  signer: string;
  signer_display: string;
  signed_at: string;
  content_sha256: string;
  status: "signed" | "superseded";
  comment: string;
  valid: boolean;
  voided_at: string | null;
  void_reason: string;
  /** The current user may void it: its signer, or a consultant in the department. */
  can_void: boolean;
}

export interface AttestationList {
  locked: boolean;
  cosign_expected: boolean;
  can_sign: boolean;
  can_cosign: boolean;
  /** The current user signed as author, so they cannot also co-sign. */
  author_is_me: boolean;
  can_addendum: boolean;
  /** SHA-256 of the record as it is now; a sign challenge must name it. */
  content_sha256: string;
  results: Attestation[];
}

export interface Summary {
  author?: Attestation;
  cosigner?: Attestation;
  /** A live signature whose content no longer matches the record. */
  hasInvalid: boolean;
  awaitingCosign: boolean;
}

/** The live author/co-signature of a record, and what is still missing. */
export function summarize(list: AttestationList): Summary {
  const live = list.results.filter((a) => a.status === "signed");
  const author = live.find((a) => a.role === "author");
  const cosigner = live.find((a) => a.role === "cosigner");
  return {
    author,
    cosigner,
    hasInvalid: live.some((a) => !a.valid),
    awaitingCosign: !!author && list.cosign_expected && !cosigner,
  };
}

/** Which button, if any, the current user should see. */
export function nextAction(list: AttestationList): "sign" | "cosign" | null {
  const { author, cosigner } = summarize(list);
  if (!author) return list.can_sign ? "sign" : null;
  if (
    !cosigner &&
    list.cosign_expected &&
    list.can_cosign &&
    !list.author_is_me
  )
    return "cosign";
  return null;
}
