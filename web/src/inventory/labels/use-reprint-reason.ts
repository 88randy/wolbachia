import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLanguage } from "../../i18n/use-language";
import { useInventoryContext } from "../use-inventory-context";
import { reprintReasonsOptions } from "./label-server";
import type { ReprintReason } from "./label-server";

export type ReprintChoice = { code: string; text: string };
export type ReasonProblem = "reason" | "text";

/** Label of a catalog item in the user's language (the organization writes both). */
export function useReasonLabel(): (item: ReprintReason) => string {
  const { language } = useLanguage();
  return (item) =>
    language === "en" && item.label_en.trim() !== "" ? item.label_en : item.label_es;
}

/** Label of a stored reason code, also after it was deactivated; an unknown code reads as itself. */
export function useReprintReasonLabel(): (code: string) => string {
  const catalog = useQuery(reprintReasonsOptions(useInventoryContext()));
  const labelOf = useReasonLabel();
  return (code) => {
    const item = catalog.data?.find((candidate) => candidate.code === code);
    return item === undefined ? code : labelOf(item);
  };
}

function useReasonInput() {
  const [code, setCode] = useState("");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<ReasonProblem | undefined>();
  return { code, text, problem, setCode, setText, setProblem };
}

/**
 * The reprint reason form: a code from the organization's catalog, and free text only when the
 * chosen item is "Other". `submit` returns the choice, or shows the first problem to fix.
 */
export function useReprintReason() {
  const catalog = useQuery(reprintReasonsOptions(useInventoryContext()));
  const input = useReasonInput();
  const items = (catalog.data ?? []).filter((item) => item.is_active);
  const isOther = items.find((item) => item.code === input.code)?.is_other === true;
  const submit = (): ReprintChoice | undefined => {
    const next =
      input.code === "" ? "reason" : isOther && input.text.trim() === "" ? "text" : undefined;
    input.setProblem(next);
    return next === undefined
      ? { code: input.code, text: isOther ? input.text.trim() : "" }
      : undefined;
  };
  return {
    ...{ items, isOther, submit, code: input.code, text: input.text, problem: input.problem },
    ...{ isLoading: catalog.isPending, isError: catalog.isError },
    retry: () => void catalog.refetch(),
    chooseCode: (next: string) => {
      input.setCode(next);
      input.setProblem(undefined);
    },
    setText: (next: string) => {
      input.setText(next);
      input.setProblem(undefined);
    },
  };
}
export type ReprintReasonForm = ReturnType<typeof useReprintReason>;
