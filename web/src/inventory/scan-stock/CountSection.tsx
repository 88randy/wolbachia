import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import type { MessageKey } from "@wolbachia/i18n";

interface CountSectionProps<Row> {
  title: MessageKey;
  hint?: MessageKey;
  rows: readonly Row[];
  columns: readonly CardTableColumn<Row>[];
  rowKey: (row: Row) => string;
}

/** One group of a count result (found, missing...): a titled table with the exact count. */
export function CountSection<Row>({ title, hint, rows, columns, rowKey }: CountSectionProps<Row>) {
  const { t } = useTranslation();
  return (
    <Section title={t(title, { count: rows.length })} description={hint && t(hint)} inset="flush">
      {rows.length === 0 ? (
        <p className="m-0 p-5 text-label text-ink-2">{t("stockScan.count.sectionEmpty")}</p>
      ) : (
        <CardTable
          label={t(title, { count: rows.length })}
          columns={columns}
          rows={rows}
          rowKey={rowKey}
        />
      )}
    </Section>
  );
}
