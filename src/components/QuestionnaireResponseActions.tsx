import SignaturePanel from "@/components/SignaturePanel";

interface Props {
  responseId: string;
  className?: string;
}

/** Plugin slot `QuestionnaireResponseActions`. Props mirror care_fe/src/pluginTypes.ts. */
export default function QuestionnaireResponseActions({
  responseId,
  className,
}: Props) {
  return (
    <SignaturePanel
      resourceType="questionnaire_response"
      resourceId={responseId}
      className={className ?? "mb-3"}
    />
  );
}
