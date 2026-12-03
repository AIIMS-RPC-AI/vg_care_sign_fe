import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import Addenda from "@/components/Addenda";
import Page from "@/components/Page";
import SignForm from "@/components/SignForm";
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
  const key = ["vg_care_sign", "attestations", resourceType, resourceId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => API.attestations(resourceType, resourceId),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status < 500) && count < 2,
    staleTime: 30 * 1000,
  });
  if (!data) return null;

  const summary = summarize(data);
  const action = nextAction(data);
  const when = (iso: string) => formatDateTime(iso, i18n.language);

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
        {action && formOpen && (
          <div className="mt-2">
            <SignForm
              resourceType={resourceType}
              resourceId={resourceId}
              role={action === "sign" ? "author" : "cosigner"}
              onCancel={() => setFormOpen(false)}
              onSigned={() => {
                setFormOpen(false);
                void queryClient.invalidateQueries({
                  queryKey: ["vg_care_sign"],
                });
                onSigned?.();
              }}
            />
          </div>
        )}
        {data.locked && (
          <div className="mt-2 grid gap-2">
            <p className="text-xs text-gray-600">{t("sign__locked")}</p>
            <Addenda
              resourceType={resourceType}
              resourceId={resourceId}
              canAdd={data.can_addendum}
            />
          </div>
        )}
      </div>
    </Page>
  );
}
