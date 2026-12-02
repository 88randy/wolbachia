import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "../../ui/Button";
import { InlineNotice } from "../../ui/InlineNotice";
import { Skeleton } from "../../ui/Skeleton";
import { buttonVariants } from "../../ui/button-variants";
import type { Tone } from "../../ui/tone";
import { Section } from "./Section";

type Target = Pick<LinkProps, "to" | "search" | "params">;

export interface InboxItem {
  id: string;
  /** Chip it belongs to (`receive`, `dispatch`...). */
  kind: string;
  tone: Tone;
  /** Human code, in mono. */
  code: string;
  title: string;
  meta?: ReactNode;
  action: { label: string; link: Target };
}

interface InboxProps {
  title: string;
  kinds: readonly { id: string; label: string }[];
  items: readonly InboxItem[];
  isLoading: boolean;
  viewAll: Target;
  /** Rows shown before "Ver todo". */
  limit?: number;
  /** A source failed: an inline notice with retry; rows of the other sources stay. */
  error?: { label: string; onRetry: () => void };
}

function InboxError({ error }: { error: NonNullable<InboxProps["error"]> }) {
  const { t } = useTranslation();
  return (
    <InlineNotice
      tone="critical"
      action={
        <Button variant="secondary" size="sm" onClick={error.onRetry}>
          {t("common.actions.retry")}
        </Button>
      }
    >
      <p>{error.label}</p>
    </InlineNotice>
  );
}

const DOT: Record<Tone, string> = {
  success: "bg-success-fg",
  warning: "bg-warning-fg",
  critical: "bg-critical-fg",
  info: "bg-action",
  neutral: "bg-ink-3",
};

function InboxRow({ item }: { item: InboxItem }) {
  return (
    <li className="flex min-w-0 items-center gap-3 py-3">
      <span aria-hidden="true" className={cn("size-2 flex-none rounded-full", DOT[item.tone])} />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="font-mono text-label font-semibold text-ink">{item.code}</span>
        <span className="text-label text-ink">{item.title}</span>
        {item.meta && <span className="text-caption text-ink-2">{item.meta}</span>}
      </div>
      <Link {...item.action.link} className={buttonVariants({ variant: "tertiary", size: "sm" })}>
        {item.action.label}
      </Link>
    </li>
  );
}

function InboxBody({ items, isLoading }: { items: readonly InboxItem[]; isLoading: boolean }) {
  const { t } = useTranslation();
  if (isLoading && items.length === 0)
    return (
      <div
        className="flex flex-col gap-4 py-3"
        role="status"
        aria-label={t("states.loading.label")}
      >
        <Skeleton />
        <Skeleton />
        <Skeleton />
      </div>
    );
  if (items.length === 0)
    return (
      <p className="m-0 flex items-center gap-2 py-4 text-label text-ink-2">
        <CircleCheck aria-hidden="true" className="size-4 text-success-fg" />
        {t("kit.inbox.empty")}
      </p>
    );
  return (
    <ul className="m-0 list-none divide-y divide-line p-0">
      {items.map((item) => (
        <InboxRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

interface KindsProps {
  kinds: InboxProps["kinds"];
  value: string;
  onChange: (kind: string) => void;
}

function InboxKinds({ kinds, value, onChange }: KindsProps) {
  const { t } = useTranslation();
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
      aria-label={t("kit.inbox.filter")}
      className="flex-wrap justify-start"
    >
      {[{ id: "all", label: t("kit.inbox.all") }, ...kinds].map((option) => (
        <ToggleGroupItem key={option.id} value={option.id} size="sm" className="px-3">
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Nothing pending at all: one line (title, "all clear", "Ver todo") instead of an empty card. */
function InboxClear({ title, viewAll }: Pick<InboxProps, "title" | "viewAll">) {
  const { t } = useTranslation();
  return (
    <section className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-surface px-5 py-3 text-ink shadow-card">
      <h2 className="m-0 text-sm leading-6 font-semibold">{title}</h2>
      <p className="m-0 flex flex-1 items-center gap-2 text-label text-ink-2">
        <CircleCheck aria-hidden="true" className="size-4 text-success-fg" />
        {t("kit.inbox.empty")}
      </p>
      <Link {...viewAll} className="text-label font-medium text-action-strong">
        {t("kit.inbox.viewAll")}
      </Link>
    </section>
  );
}

/** A compact pending list: kind chips, the first rows and "Ver todo". Oldest first per kind. */
export function Inbox(props: InboxProps) {
  const { title, kinds, items, isLoading, viewAll, limit = 4, error } = props;
  const { t } = useTranslation();
  const [kind, setKind] = useState("all");
  if (!isLoading && !error && items.length === 0)
    return <InboxClear title={title} viewAll={viewAll} />;
  const shown = items.filter((item) => kind === "all" || item.kind === kind).slice(0, limit);
  return (
    <Section
      title={title}
      actions={
        <Link {...viewAll} className="text-label font-medium text-action-strong">
          {t("kit.inbox.viewAll")}
        </Link>
      }
    >
      <InboxKinds kinds={kinds} value={kind} onChange={setKind} />
      {error && <InboxError error={error} />}
      {/* A failed source is not "all clear": the empty line only shows without an error. */}
      {(shown.length > 0 || isLoading || !error) && (
        <InboxBody items={shown} isLoading={isLoading} />
      )}
    </Section>
  );
}
