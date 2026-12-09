import type { Schemas } from "@wolbachia/api-client";
import { ClosedQuadrantBanner } from "./ClosedQuadrantBanner";
import { ReopenQuadrantDialog } from "./ReopenQuadrantDialog";
import type { GeographyScope } from "./use-w-15";

interface Props {
  scope: GeographyScope;
  quadrant: Schemas["Quadrant"];
  refresh: () => Promise<number | null>;
}

/** The closed banner of a quadrant; "Open quadrant" is only offered to who holds `quadrant.close`. */
export function ClosedQuadrantNotice({ scope, quadrant, refresh }: Props) {
  const version = quadrant.current_version;
  if (!version?.is_closed) return null;
  const canReopen = scope.me.permissions.includes("quadrant.close");
  return (
    <ClosedQuadrantBanner
      closure={version.closure}
      action={
        canReopen ? (
          <ReopenQuadrantDialog
            code={quadrant.code}
            quadrant={{ id: quadrant.id, revision: version.revision }}
            refresh={() => void refresh()}
          />
        ) : undefined
      }
    />
  );
}
