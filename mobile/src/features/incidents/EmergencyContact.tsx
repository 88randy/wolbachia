import { AppText } from "../../ui/AppText.tsx";
import { useT } from "../../i18n/I18nProvider.tsx";
import { CallAction } from "./CallAction.tsx";
import { NO_CONTACTS, callAvailability } from "./domain.ts";
import type { M12Model } from "./use-m-12.ts";

/** Unlocked P24: emergency first, then the work desk; both only open the native dialer. */
export function EmergencyContact({ model }: { readonly model: M12Model }) {
  const t = useT();
  const contacts = model.state?.contacts ?? NO_CONTACTS;
  return (
    <>
      {(["emergency", "work"] as const).map((purpose) => (
        <CallAction
          key={purpose}
          purpose={purpose}
          availability={callAvailability(purpose, { contacts, isLocked: false })}
          outcome={model.dial?.purpose === purpose ? model.dial.outcome : null}
          onCall={() => {
            void model.call(purpose);
          }}
        />
      ))}
      <AppText variant="body" tone="secondary" className="text-center">
        {t("mobile.incidents.callFallback")}
      </AppText>
    </>
  );
}
