import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { API, type ResourceType } from "@/utils/api";
import { formatDateTime } from "@/utils/format";

const schema = z.object({ text: z.string().trim().min(1).max(10000) });
type Values = z.infer<typeof schema>;

interface Props {
  resourceType: ResourceType;
  resourceId: string;
  canAdd: boolean;
}

/** Corrections to a signed record. Append-only: listed, never edited. */
export default function Addenda({ resourceType, resourceId, canAdd }: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const key = ["vg_care_sign", "addenda", resourceType, resourceId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => API.addenda(resourceType, resourceId),
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { text: "" },
  });
  const add = useMutation({
    mutationFn: (values: Values) =>
      API.addAddendum({
        resource_type: resourceType,
        resource_id: resourceId,
        text: values.text,
      }),
    onSuccess: () => {
      form.reset();
      return queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const items = data?.results ?? [];
  if (!items.length && !canAdd) return null;

  return (
    <section className="grid gap-2" aria-label={t("sign__addenda")}>
      <h4 className="text-sm font-semibold">{t("sign__addenda")}</h4>
      {items.map((a) => (
        <div key={a.id} className="rounded-md border bg-gray-50 p-2 text-sm">
          <p className="whitespace-pre-wrap break-words">{a.text}</p>
          <p className="mt-1 text-xs text-gray-600">
            {a.author_display} · {formatDateTime(a.created_date, i18n.language)}
          </p>
        </div>
      ))}
      {canAdd && (
        <form
          onSubmit={form.handleSubmit((values) => add.mutate(values))}
          className="grid gap-2"
        >
          <textarea
            {...form.register("text")}
            rows={2}
            maxLength={10000}
            aria-label={t("sign__addendum_label")}
            placeholder={t("sign__addendum_label")}
            className="rounded-md border p-2 text-sm"
          />
          {add.isError && (
            <p role="alert" className="text-sm text-red-600">
              {t("sign__error_failed")}
            </p>
          )}
          <div>
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={add.isPending}
            >
              {t("sign__addendum_add")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
