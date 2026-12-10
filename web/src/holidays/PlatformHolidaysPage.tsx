import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { countryName } from "../format/display-names";
import { Select } from "../forms/Select";
import { COUNTRIES } from "../platform/wizard/timezones";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { countryHolidaysOptions, useHolidayScope } from "./holiday-queries";
import type { HolidayVersion } from "./holiday-queries";
import { HolidayRevisionSheet } from "./HolidayRevisionSheet";
import { HolidayYearSection } from "./HolidayYearSection";

function CountryYear({ country, version }: { country: string; version: HolidayVersion }) {
  const { t } = useTranslation();
  return (
    <HolidayYearSection
      year={version.year}
      version={version}
      rows={version.dates}
      actions={
        <HolidayRevisionSheet
          key={version.id}
          country={country}
          year={version.year}
          dates={version.dates}
          revision={version.revision}
          trigger={t("holidays.action.newRevision")}
        />
      }
    />
  );
}

function CountryYears({ country }: { country: string }) {
  const { t } = useTranslation();
  const scope = useHolidayScope();
  const query = useQuery({
    ...countryHolidaysOptions(scope, country),
    enabled: scope.identity.isSettled,
  });
  if (query.isError)
    return <ErrorState message={t("holidays.error.load")} onRetry={() => void query.refetch()} />;
  if (!query.data) return <CardSkeleton />;
  if (query.data.length === 0)
    return <p className="m-0 text-label text-ink-2">{t("holidays.list.noYears")}</p>;
  return query.data.map((version) => (
    <CountryYear key={version.id} country={country} version={version} />
  ));
}

function CountryPicker(props: { country: string; onChange: (country: string) => void }) {
  const { t, i18n } = useTranslation();
  const options = COUNTRIES.map((code) => ({
    value: code,
    label: countryName(code, i18n.language),
  })).sort((a, b) => a.label.localeCompare(b.label, i18n.language));
  return (
    <div className="max-w-xs">
      <Select
        id="holiday-country"
        label={t("holidays.platform.country")}
        value={props.country}
        options={options}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    </div>
  );
}

/** W77: the national holiday sets per country and year, kept by platform admins (#462 S5). */
export function PlatformHolidaysPage() {
  const { t } = useTranslation();
  const [country, setCountry] = useState<string>("MX");
  const newYear = (
    <HolidayRevisionSheet
      key={country}
      country={country}
      year={null}
      dates={[]}
      revision={0}
      trigger={t("holidays.action.newYear")}
    />
  );
  return (
    <ListPage
      title={t("holidays.platform.title")}
      description={t("holidays.platform.description")}
      actions={newYear}
    >
      <CountryPicker country={country} onChange={setCountry} />
      <CountryYears country={country} />
    </ListPage>
  );
}
