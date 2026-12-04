import type { SsoConfig } from "@/utils/stepUp";
import type { Attestation, AttestationList } from "@/utils/summary";

const STAFF_TOKEN_KEY = "care_access_token";
const BASE_PATH = "/api/vg_care_sign";

export type ResourceType =
  "questionnaire_response" | "file_upload" | "report_upload";
export type Role = "author" | "cosigner";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function readErrorMessage(status: number, data: unknown) {
  const detail = (data as { detail?: unknown } | null)?.detail;
  return typeof detail === "string"
    ? detail
    : `Request failed with status ${status}`;
}

async function request<T>(
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
  query?: Record<string, string | number | undefined>,
): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) search.append(key, String(value));
  }
  const qs = search.toString();
  const token = localStorage.getItem(STAFF_TOKEN_KEY);
  const response = await fetch(
    `${window.CARE_API_URL}${path}${qs ? `?${qs}` : ""}`,
    {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  // Text first so empty bodies do not throw.
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      readErrorMessage(response.status, data),
    );
  }
  return data as T;
}

export interface Challenge {
  challenge_id: string;
  nonce: string;
  /** The `acr` the step-up login must reach; empty when the server requires none. */
  acr_values?: string;
  content_sha256: string;
  expires_at: string;
}

export interface Addendum {
  id: string;
  author_display: string;
  text: string;
  created_date: string;
  /** False for addenda saved before they had to be signed. */
  signed: boolean;
}

/** The second call of a step-up action: the challenge and the fresh id_token. */
export interface Redeem {
  challenge_id: string;
  id_token: string;
}

export interface PendingItem {
  attestation: string;
  resource_type: ResourceType;
  resource_id: string;
  policy_key: string;
  patient: { id: string; name: string };
  encounter: string;
  signer_display: string;
  signed_at: string;
}

export const API = {
  /** vg_care_sso's public config: the IdP endpoints and the client id. */
  ssoConfig: () => request<SsoConfig>("/api/vg_care_sso/config/"),
  challenge: (body: {
    resource_type: ResourceType;
    resource_id: string;
    role: Role;
    /** The content hash shown with the preview; the server refuses another version. */
    expected_sha256: string;
  }) => request<Challenge>(`${BASE_PATH}/challenge/`, "POST", body),
  sign: (body: { challenge_id: string; id_token: string; comment: string }) =>
    request<Attestation>(`${BASE_PATH}/sign/`, "POST", body),
  attestations: (resourceType: ResourceType, resourceId: string) =>
    request<AttestationList>(`${BASE_PATH}/attestations/`, "GET", undefined, {
      resource_type: resourceType,
      resource_id: resourceId,
    }),
  pendingCosign: (facility: string, limit: number, offset: number) =>
    request<{ count: number; results: PendingItem[] }>(
      `${BASE_PATH}/pending-cosign/`,
      "GET",
      undefined,
      { facility, limit, offset },
    ),
  addenda: (resourceType: ResourceType, resourceId: string) =>
    request<{ results: Addendum[] }>(
      `${BASE_PATH}/addenda/`,
      "GET",
      undefined,
      {
        resource_type: resourceType,
        resource_id: resourceId,
      },
    ),
  addendumChallenge: (body: {
    resource_type: ResourceType;
    resource_id: string;
    text: string;
  }) => request<Challenge>(`${BASE_PATH}/addenda/challenge/`, "POST", body),
  addAddendum: (body: Redeem) =>
    request<Addendum>(`${BASE_PATH}/addenda/`, "POST", body),
  voidChallenge: (body: { attestation: string; reason: string }) =>
    request<Challenge>(`${BASE_PATH}/void/challenge/`, "POST", body),
  voidSignature: (body: Redeem) =>
    request<Attestation>(`${BASE_PATH}/void/`, "POST", body),
};

/** Code-for-token exchange at the IdP (public client, PKCE). Returns only the id_token. */
export async function exchangeCode(
  config: SsoConfig,
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<string> {
  if (!config.token_endpoint || !config.client_id) {
    throw new Error("SSO is not configured");
  }
  const response = await fetch(config.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: config.client_id,
      code_verifier: verifier,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.id_token !== "string") {
    throw new ApiError(response.status, "Token exchange failed");
  }
  return data.id_token;
}
