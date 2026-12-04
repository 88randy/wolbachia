import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Counter } from "../../ui/Counter.tsx";
import { SectionTitle } from "../../ui/SectionTitle.tsx";
import { TextField } from "../../ui/TextField.tsx";
import { CommunityChoiceList } from "./CommunityChoiceList.tsx";
import { CommunityIncidentLink } from "./CommunityIncidentLink.tsx";
import type { CommunityModel } from "./use-community.ts";

/** One step after another on a single scroll: what, where, how many, what was agreed. */
export function CommunityForm({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  const locale = useLocale();
  const { options, draft, isSaving } = model;
  if (options === null) return null;
  return (
    <>
      <SectionTitle title={t("courier.flow.community.typeTitle")} />
      <CommunityChoiceList
        options={options.types.map((type) => ({
          id: type.id,
          label: locale === "en" && type.label_en ? type.label_en : type.label_es,
        }))}
        selectedId={draft.typeId}
        onSelect={(typeId) => {
          model.edit({ typeId });
        }}
        emptyLabel={t("courier.flow.community.noTypes")}
        disabled={isSaving}
      />
      {model.needsOther ? (
        <TextField
          label={t("courier.flow.community.otherLabel")}
          value={draft.otherText}
          onChangeText={(otherText) => {
            model.edit({ otherText });
          }}
          editable={!isSaving}
          maxLength={1000}
        />
      ) : null}
      <SectionTitle title={t("courier.flow.community.zoneTitle")} />
      <CommunityChoiceList
        options={options.zones.map((zone) => ({
          id: zone.id,
          label: zone.code,
          hint: zone.quadrant_code,
        }))}
        selectedId={draft.zoneId}
        onSelect={(zoneId) => {
          model.edit({ zoneId });
        }}
        emptyLabel={t("courier.flow.community.noZones")}
        disabled={isSaving}
      />
      <Counter
        label={t("courier.flow.community.attendance")}
        value={draft.attendance}
        min={0}
        onChange={(attendance) => {
          model.edit({ attendance });
        }}
      />
      <SectionTitle title={t("courier.flow.community.agreementsTitle")} />
      <TextField
        label={t("courier.flow.community.agreementsTitle")}
        value={draft.agreements}
        onChangeText={(agreements) => {
          model.edit({ agreements });
        }}
        editable={!isSaving}
        multiline
        maxLength={1000}
      />
      <AppText variant="caption" tone="secondary">
        {t("courier.flow.community.privacyHint")}
      </AppText>
      <CommunityIncidentLink model={model} />
    </>
  );
}
