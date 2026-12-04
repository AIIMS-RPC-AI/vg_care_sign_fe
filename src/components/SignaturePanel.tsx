import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import Addenda from "@/components/Addenda";
import Page from "@/components/Page";
import SignForm from "@/components/SignForm";
import VoidForm from "@/components/VoidForm";
import { Button } from "@/components/ui/button";
import { API, ApiError, type ResourceType } from "@/utils/api";
import { formatDateTime } from "@/utils/format";
import { nextAction, summarize } from "@/utils/summary";

interface Props {
  resourceType: ResourceType;
  resourceId: string;
  className?: string;
  /** Called after this user signed, e.g. to refresh a list around the panel. */
  onSigned?: () => void;
}

/**
 * Signature badges, the Sign / Co-sign action and addenda for one record. Shows nothing
 * for a record that cannot be signed (policy) or that the user cannot read.
 */
export default function SignaturePanel({
  resourceType,
  resourceId,
  className,
  onSigned,
}: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);
  const key = ["vg_care_sign", "attestations", resourceType, resourceId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => API.attestations(resourceType, resourceId),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status < 500) && count < 2,
    staleTime: 30 * 1000,
  });
  // The version on screen is the one first loaded with the preview: later refetches must
  // not move it, or a file replaced meanwhile would be signed unseen (review finding 9).
  const shownSha256 = useRef<string>(undefined);
  if (!data) return null;
  shownSha256.current ??= data.content_sha256;

  const summary = summarize(data);
  const action = nextAction(data);
  const when = (iso: string) => formatDateTime(iso, i18n.language);
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["vg_care_sign"] });
  const voidable = [summary.author, summary.cosigner].filter(
    (a) => a?.can_void,
  );
  const voided = data.results.filter((a) => a.voided_at);

  return (
    <Page>
      <div className={className}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {summary.author && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">
              {t("sign__signed_by", {
                name: summary.author.signer_display,
                date: when(summary.author.signed_at),
              })}
              {summary.cosigner &&
                ` · ${t("sign__cosigned_by", {
                  name: summary.cosigner.signer_display,
                  date: when(summary.cosigner.signed_at),
                })}`}
            </span>
          )}
          {summary.awaitingCosign && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
              {t("sign__awaiting_cosign")}
            </span>
          )}
          {summary.hasInvalid && (
            <span
              role="alert"
              className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-800"
            >
              {t("sign__invalid")}
            </span>
          )}
          {action && !formOpen && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setFormOpen(true)}
            >
              {t(action === "sign" ? "sign__sign" : "sign__cosign")}
            </Button>
          )}
        </div>
        {!voiding && voidable.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-2">
            {voidable.map((a) => (
              <Button
                key={a!.id}
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-xs text-red-700"
                onClick={() => setVoiding(a!.id)}
              >
                {t(
                  a!.role === "author"
                    ? "sign__void_author"
                    : "sign__void_cosigner",
                )}
              </Button>
            ))}
          </div>
        )}
        {voiding && (
          <div className="mt-2">
            <VoidForm
              attestationId={voiding}
              isAuthor={summary.author?.id === voiding}
              hasCosign={!!summary.cosigner}
              onCancel={() => setVoiding(null)}
              onVoided={() => {
                setVoiding(null);
                refresh();
                onSigned?.();
              }}
            />
          </div>
        )}
        {voided.length > 0 && (
          <ul className="mt-1 grid gap-0.5 text-xs text-gray-500">
            {voided.map((a) => (
              <li key={a.id} className="line-through decoration-gray-400">
                <span className="no-underline">
                  {t("sign__voided", {
                    name: a.signer_display,
                    date: when(a.voided_at!),
                    reason: a.void_reason,
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        {action && formOpen && (
          <div className="mt-2">
            <SignForm
              resourceType={resourceType}
              resourceId={resourceId}
              role={action === "sign" ? "author" : "cosigner"}
              expectedSha256={shownSha256.current}
              onCancel={() => setFormOpen(false)}
              onSigned={() => {
                setFormOpen(false);
                refresh();
                onSigned?.();
              }}
            />
          </div>
        )}
        <div className="mt-2 grid gap-2">
          {data.locked && (
            <p className="text-xs text-gray-600">{t("sign__locked")}</p>
          )}
          {/* Addenda stay visible after a voided signature unlocks the record. */}
          <Addenda
            resourceType={resourceType}
            resourceId={resourceId}
            canAdd={data.locked && data.can_addendum}
          />
        </div>
      </div>
    </Page>
  );
}
