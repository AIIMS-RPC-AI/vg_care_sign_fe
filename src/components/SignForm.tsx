import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import type { ResourceType, Role } from "@/utils/api";
import { ApiError } from "@/utils/api";
import { openSignPopup, SignError, signWithStepUp } from "@/utils/signFlow";

const schema = z.object({ comment: z.string().max(1000) });
type Values = z.infer<typeof schema>;

interface Props {
  resourceType: ResourceType;
  resourceId: string;
  role: Role;
  onSigned: () => void;
  onCancel: () => void;
}

/** Optional comment, then a fresh login in a popup. The signature is recorded server-side. */
export default function SignForm({
  resourceType,
  resourceId,
  role,
  onSigned,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { comment: "" },
  });
  const busy = form.formState.isSubmitting;

  const submit = async (values: Values) => {
    setError(null);
    // Opened here, not after an await, so the browser allows it.
    const popup = openSignPopup();
    try {
      await signWithStepUp(popup, {
        resourceType,
        resourceId,
        role,
        comment: values.comment,
      });
      onSigned();
    } catch (e) {
      if (e instanceof SignError) setError(t(`sign__error_${e.reason}`));
      else if (e instanceof ApiError)
        setError(t(`sign__error_http_${e.status}`, t("sign__error_failed")));
      else setError(t("sign__error_failed"));
    }
  };

  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      className="grid gap-2 rounded-md border p-3"
      aria-label={t(role === "author" ? "sign__sign" : "sign__cosign")}
    >
      <label className="grid gap-1 text-sm">
        {t("sign__comment")}
        <textarea
          {...form.register("comment")}
          rows={2}
          maxLength={1000}
          className="rounded-md border p-2 text-sm"
          placeholder={t("sign__comment_placeholder")}
        />
      </label>
      <p className="text-xs text-gray-600">{t("sign__reauth_notice")}</p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? t("sign__waiting") : t("sign__confirm")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {t("sign__cancel")}
        </Button>
      </div>
    </form>
  );
}
