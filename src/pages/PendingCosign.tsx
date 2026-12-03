import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import SignaturePanel from "@/components/SignaturePanel";
import { Button } from "@/components/ui/button";
import { API, type PendingItem } from "@/utils/api";
import { formatDateTime } from "@/utils/format";

const PAGE_SIZE = 20;

/** Where the record can be opened in CARE. */
function recordPath(facilityId: string, item: PendingItem): string {
  const encounter = `/facility/${facilityId}/patient/${item.patient.id}/encounter/${item.encounter}`;
  return item.resource_type === "questionnaire_response"
    ? `${encounter}/questionnaire_response/${item.resource_id}`
    : `${encounter}/report/${item.resource_id}`;
}

/** Author-signed records waiting for a co-signature in the user's departments. */
export default function PendingCosign({ facilityId }: { facilityId: string }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const key = ["vg_care_sign", "pending", facilityId, page];
  const { data, isLoading, isError } = useQuery({
    queryKey: key,
    queryFn: () => API.pendingCosign(facilityId, PAGE_SIZE, page * PAGE_SIZE),
  });
  const items = data?.results ?? [];
  const count = data?.count ?? 0;

  return (
    <div className="mx-auto grid max-w-4xl gap-4 p-4">
      <h1 className="text-xl font-semibold">{t("sign__pending_title")}</h1>
      {isLoading && <p role="status">{t("sign__loading")}</p>}
      {isError && (
        <p role="alert" className="text-sm text-red-600">
          {t("sign__pending_error")}
        </p>
      )}
      {data && items.length === 0 && (
        <p className="text-sm text-gray-600">{t("sign__pending_empty")}</p>
      )}
      <ul className="grid gap-3">
        {items.map((item) => (
          <li
            key={item.attestation}
            className="grid gap-2 rounded-md border p-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <a
                className="font-medium underline"
                href={recordPath(facilityId, item)}
              >
                {item.patient.name}
              </a>
              <span className="text-xs text-gray-600">
                {t(`sign__policy__${item.policy_key}`, item.policy_key)}
              </span>
            </div>
            <p className="text-xs text-gray-600">
              {t("sign__signed_by", {
                name: item.signer_display,
                date: formatDateTime(item.signed_at, i18n.language),
              })}
            </p>
            <SignaturePanel
              resourceType={item.resource_type}
              resourceId={item.resource_id}
              onSigned={() =>
                void queryClient.invalidateQueries({
                  queryKey: ["vg_care_sign", "pending"],
                })
              }
            />
          </li>
        ))}
      </ul>
      {count > PAGE_SIZE && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {t("sign__previous")}
          </Button>
          <span className="text-sm">
            {t("sign__page", {
              page: page + 1,
              pages: Math.ceil(count / PAGE_SIZE),
            })}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={(page + 1) * PAGE_SIZE >= count}
            onClick={() => setPage(page + 1)}
          >
            {t("sign__next")}
          </Button>
        </div>
      )}
    </div>
  );
}
