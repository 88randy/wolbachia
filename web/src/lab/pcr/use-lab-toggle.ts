import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useToast } from "../../ui/toast-context";
import { useLabScope } from "../use-lab-scope";
import { pcrErrorKey } from "./pcr-api";
import type { ExternalLab } from "./pcr-api";

/** Activates or deactivates an external laboratory (never deleted); the result is a toast. */
export function useLabToggle() {
  const { t } = useTranslation();
  const scope = useLabScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (lab: ExternalLab) =>
      unwrap(
        await scope.client.PATCH("/api/v1/external-labs/{id}/", {
          params: { path: { id: lab.id } },
          body: { is_active: !lab.is_active },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast({ message: t("pcr.labs.saved"), tone: "success" });
    },
    onError: (caught) => {
      showToast({ message: t(pcrErrorKey(caught)), tone: "critical" });
    },
  });
}
