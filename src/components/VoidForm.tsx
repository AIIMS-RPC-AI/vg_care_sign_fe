import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { API } from "@/utils/api";
import { openSignPopup, stepUpError, withStepUp } from "@/utils/signFlow";

const schema = z.object({ reason: z.string().trim().min(3).max(1000) });
type Values = z.infer<typeof schema>;

interface Props {
  attestationId: string;
  isAuthor: boolean;
  /** The record has a live co-signature, which voiding the author's also voids. */
  hasCosign: boolean;
  onVoided: () => void;
  onCancel: () => void;
}

/** Void a signature made in error: a reason, then the authenticator code in the pop-up. */
export default function VoidForm({
  attestationId,
  isAuthor,
  hasCosign,
  onVoided,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });
  const busy = form.formState.isSubmitting;

  const submit = async (values: Values) => {
    setError(null);
    const popup = openSignPopup();
    try {
      await withStepUp(
        popup,
        () =>
          API.voidChallenge({
            attestation: attestationId,
            reason: values.reason,
          }),
        (challenge_id, id_token) =>
          API.voidSignature({ challenge_id, id_token }),
      );
      onVoided();
    } catch (e) {
      setError(stepUpError(t, e));
    }
  };

  return (
    <form
      onSubmit={form.handleSubmit(submit)}
      className="grid gap-2 rounded-md border border-red-200 p-3"
      aria-label={t("sign__void")}
    >
      <label className="grid gap-1 text-sm">
        {t("sign__void_reason")}
        <textarea
          {...form.register("reason")}
          rows={2}
          maxLength={1000}
          className="rounded-md border p-2 text-sm"
        />
      </label>
      {form.formState.errors.reason && (
        <p role="alert" className="text-sm text-red-600">
          {t("sign__void_reason_required")}
        </p>
      )}
      <p className="text-xs text-gray-600">
        {t(
          isAuthor
            ? hasCosign
              ? "sign__void_notice_author_cosigned"
              : "sign__void_notice_author"
            : "sign__void_notice",
        )}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="destructive" disabled={busy}>
          {busy ? t("sign__waiting") : t("sign__void_confirm")}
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
