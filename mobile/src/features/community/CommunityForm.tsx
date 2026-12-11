import { useLocale, useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Counter } from "../../ui/Counter.tsx";
import { SectionTitle } from "../../ui/SectionTitle.tsx";
import { TextField } from "../../ui/TextField.tsx";
import { CommunityChoiceList } from "./CommunityChoiceList.tsx";
import { CommunityIncidentLink } from "./CommunityIncidentLink.tsx";
import type { CommunityModel } from "./use-community.ts";

type Options = NonNullable<CommunityModel["options"]>;

function OtherField({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  if (!model.needsOther) return null;
  return (
    <TextField
      label={t("courier.flow.community.otherLabel")}
      value={model.draft.otherText}
      onChangeText={(otherText) => {
        model.edit({ otherText });
      }}
      editable={!model.isSaving}
      maxLength={1000}
    />
  );
}

function TypeSection({
  model,
  options,
}: {
  readonly model: CommunityModel;
  readonly options: Options;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <>
      <SectionTitle title={t("courier.flow.community.typeTitle")} />
      <CommunityChoiceList
        options={options.types.map((type) => ({
          id: type.id,
          label: locale === "en" && type.label_en ? type.label_en : type.label_es,
        }))}
        selectedId={model.draft.typeId}
        onSelect={(typeId) => {
          model.edit({ typeId });
        }}
        emptyLabel={t("courier.flow.community.noTypes")}
        disabled={model.isSaving}
      />
      <OtherField model={model} />
    </>
  );
}

function AttendanceCounter({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  return (
    <Counter
      label={t("courier.flow.community.attendance")}
      value={model.draft.attendance}
      min={0}
      onChange={(attendance) => {
        model.edit({ attendance });
      }}
    />
  );
}

function ZoneSection({
  model,
  options,
}: {
  readonly model: CommunityModel;
  readonly options: Options;
}) {
  const t = useT();
  return (
    <>
      <SectionTitle title={t("courier.flow.community.zoneTitle")} />
      <CommunityChoiceList
        options={options.zones.map((zone) => ({
          id: zone.id,
          label: zone.code,
          hint: zone.quadrant_code,
        }))}
        selectedId={model.draft.zoneId}
        onSelect={(zoneId) => {
          model.edit({ zoneId });
        }}
        emptyLabel={t("courier.flow.community.noZones")}
        disabled={model.isSaving}
      />
      <AttendanceCounter model={model} />
    </>
  );
}

function AgreementsSection({ model }: { readonly model: CommunityModel }) {
  const t = useT();
  return (
    <>
      <SectionTitle title={t("courier.flow.community.agreementsTitle")} />
      <TextField
        label={t("courier.flow.community.agreementsTitle")}
        value={model.draft.agreements}
        onChangeText={(agreements) => {
          model.edit({ agreements });
        }}
        editable={!model.isSaving}
        multiline
        maxLength={1000}
      />
      <AppText variant="caption" tone="secondary">
        {t("courier.flow.community.privacyHint")}
      </AppText>
    </>
  );
}

/** One step after another on a single scroll: what, where, how many, what was agreed. */
export function CommunityForm({ model }: { readonly model: CommunityModel }) {
  const { options } = model;
  if (options === null) return null;
  return (
    <>
      <TypeSection model={model} options={options} />
      <ZoneSection model={model} options={options} />
      <AgreementsSection model={model} />
      <CommunityIncidentLink model={model} />
    </>
  );
}
