import { useTranslation } from "react-i18next";
import type { Problem } from "./portal-config";

/** Translates the coded problem of a field; `undefined` when the field has none. */
export function useProblemText() {
  const { t } = useTranslation();
  return (problem: Problem | undefined) =>
    problem === undefined ? undefined : t(problem.key, problem.params);
}
