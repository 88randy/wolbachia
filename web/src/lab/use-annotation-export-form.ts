import { useRef, useState } from "react";
import type { RefObject, SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { holdsAny } from "../lookups/lookup-permissions";
import { PERSON_LOOKUP } from "../lookups/lookup-sources";
import type { LabScope } from "./lab-query";
import type { ExportDateError } from "./annotation-export-domain";
import {
  exportDateErrorField,
  MAX_EXPORT_DAYS,
  validateExportDates,
} from "./annotation-export-domain";
import { useAnnotationExportCreate } from "./use-annotation-export-create";

export type ExportFormat = "coco" | "yolo";
export type ExportSource = "lab" | "public" | "both";
type DateField = "date_from" | "date_to";

function useExportValues() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [author, setAuthor] = useState<string>();
  const [includeVoided, setIncludeVoided] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("coco");
  const [source, setSource] = useState<ExportSource>("lab");
  return {
    ...{ from, to, author, includeVoided, format, source },
    ...{ setFrom, setTo, setAuthor, setIncludeVoided, setFormat, setSource },
  };
}

/**
 * W72 create form state: dates validated on submit (and live after the first error), the field
 * at fault focused, server field errors placed on their field; the archive is built on the server.
 */
export function useAnnotationExportForm(scope: LabScope) {
  const { t } = useTranslation();
  const values = useExportValues();
  const [error, setError] = useState<ExportDateError | null>(null);
  const refs = {
    date_from: useRef<HTMLInputElement>(null),
    date_to: useRef<HTMLInputElement>(null),
  };
  const command = useAnnotationExportCreate(scope);
  const canPickAuthor = holdsAny(scope.identity.permissions, PERSON_LOOKUP.permission);
  const message =
    error === null ? undefined : t(`annotationExport.error.${error}`, { maxDays: MAX_EXPORT_DAYS });
  const fieldError = (field: DateField) =>
    (field === exportDateErrorField(values.from) ? message : undefined) ??
    (command.failure?.field === field ? t(command.failure.key, command.failure.params) : undefined);
  const revalidate = (from: string, to: string) => {
    if (error !== null) setError(validateExportDates(from, to));
  };
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateExportDates(values.from, values.to);
    setError(invalid);
    if (invalid === null) send({ values, refs, command, canPickAuthor });
    else refs[exportDateErrorField(values.from)].current?.focus();
  };
  return { values, refs, command, canPickAuthor, fieldError, revalidate, submit };
}

interface SendInput {
  values: ReturnType<typeof useExportValues>;
  refs: Record<DateField, RefObject<HTMLInputElement | null>>;
  command: ReturnType<typeof useAnnotationExportCreate>;
  canPickAuthor: boolean;
}

/** One job request; a server error on a date focuses that field. */
function send({ values, refs, command, canPickAuthor }: SendInput) {
  void command
    .submit({
      date_from: values.from,
      date_to: values.to,
      include_voided: values.includeVoided,
      format: values.format,
      source: values.source,
      ...(canPickAuthor && values.author ? { author: values.author } : {}),
    })
    .then((failure) => {
      const field = failure?.field;
      if (field === "date_from" || field === "date_to") refs[field].current?.focus();
    });
}

export type AnnotationExportFormModel = ReturnType<typeof useAnnotationExportForm>;
