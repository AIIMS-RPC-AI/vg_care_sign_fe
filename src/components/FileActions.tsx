import SignaturePanel from "@/components/SignaturePanel";
import type { ResourceType } from "@/utils/api";

interface Props {
  resourceType: Extract<ResourceType, "file_upload" | "report_upload">;
  resourceId: string;
  className?: string;
}

/** Plugin slot `FileActions`. Props mirror care_fe/src/pluginTypes.ts. */
export default function FileActions({
  resourceType,
  resourceId,
  className,
}: Props) {
  return (
    <SignaturePanel
      resourceType={resourceType}
      resourceId={resourceId}
      className={className}
    />
  );
}
