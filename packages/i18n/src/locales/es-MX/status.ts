/** Mexican Spanish messages of the `status` area: labels shared by every status domain (#448). */
import type { AreaCatalog } from "../area.ts";

export const status = {
  // One label for every voided record; it agrees with "estado" (masculine) on every screen.
  "status.label.voided": "Anulado",
  "status.label.unknown": "Estado desconocido",
} as const satisfies AreaCatalog<"status">;
