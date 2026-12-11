import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApiClient } from "../api/ApiClientProvider";
import { useLanguage } from "../i18n/use-language";
import { ME_QUERY_KEY } from "../session/me-key";
import { reportSessionError } from "../session/session-events";
import { useSessionIdentity } from "../session/use-session-identity";
import { acknowledgeNotice, noticeOptions } from "./notice-requests";
import type { Notice } from "./notice-requests";

/** Loads the notice to show and confirms it; `/me/` is asked again so the gate opens on the server's word. */
export function useNoticeGate() {
  const client = useApiClient();
  const cache = useQueryClient();
  const { language } = useLanguage();
  const identity = useSessionIdentity();
  const notice = useQuery({ ...noticeOptions(client, identity, language) });
  const [consents, setConsents] = useState<Readonly<Record<string, boolean>>>({});
  const confirm = useMutation({
    mutationFn: (current: Notice) =>
      acknowledgeNotice(client, { notice: current, locale: language, consents }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ME_QUERY_KEY }),
    onError: (error) => {
      reportSessionError(error, cache);
    },
  });
  return {
    notice,
    consents,
    setConsent: (purpose: string, isGiven: boolean) => {
      setConsents((current) => ({ ...current, [purpose]: isGiven }));
    },
    confirm,
  };
}
