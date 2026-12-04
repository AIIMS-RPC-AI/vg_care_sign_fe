import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { API, type ResourceType } from "@/utils/api";
import { formatDateTime } from "@/utils/format";
import { openSignPopup, stepUpError, withStepUp } from "@/utils/signFlow";

const schema = z.object({ text: z.string().trim().min(1).max(10000) });
type Values = z.infer<typeof schema>;

interface Props {
  resourceType: ResourceType;
  resourceId: string;
  canAdd: boolean;
}

/** Signed corrections to a signed record. Append-only: listed, never edited. */
export default function Addenda({ resourceType, resourceId, canAdd }: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const key = ["vg_care_sign", "addenda", resourceType, resourceId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => API.addenda(resourceType, resourceId),
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { text: "" },
  });
  const busy = form.formState.isSubmitting;

  const submit = async (values: Values) => {
    setError(null);
    // Opened here, not after an await, so the browser allows it.
    const popup = openSignPopup();
    try {
      await withStepUp(
        popup,
        () =>
          API.addendumChallenge({
            resource_type: resourceType,
            resource_id: resourceId,
            text: values.text,
          }),
        (challenge_id, id_token) => API.addAddendum({ challenge_id, id_token }),
      );
      form.reset();
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(stepUpError(t, e));
    }
  };

  const items = data?.results ?? [];
  if (!items.length && !canAdd) return null;

  return (
    <section className="grid gap-2" aria-label={t("sign__addenda")}>
      <h4 className="text-sm font-semibold">{t("sign__addenda")}</h4>
      {items.map((a) => (
        <div key={a.id} className="rounded-md border bg-gray-50 p-2 text-sm">
          <p className="whitespace-pre-wrap break-words">{a.text}</p>
          <p className="mt-1 text-xs text-gray-600">
            {t(a.signed ? "sign__addendum_signed_by" : "sign__addendum_by", {
              name: a.author_display,
              date: formatDateTime(a.created_date, i18n.language),
            })}
          </p>
        </div>
      ))}
      {canAdd && (
        <form onSubmit={form.handleSubmit(submit)} className="grid gap-2">
          <textarea
            {...form.register("text")}
            rows={2}
            maxLength={10000}
            aria-label={t("sign__addendum_label")}
            placeholder={t("sign__addendum_label")}
            className="rounded-md border p-2 text-sm"
          />
          <p className="text-xs text-gray-600">{t("sign__reauth_notice")}</p>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" size="sm" variant="outline" disabled={busy}>
              {busy ? t("sign__waiting") : t("sign__addendum_add")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
