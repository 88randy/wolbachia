import { STATUS_REGISTRY, statusOf, UNKNOWN_STATUS } from "@wolbachia/i18n";
import type { MessageKey, StatusDomain, StatusTone } from "@wolbachia/i18n";
import {
  Ban,
  BadgeCheck,
  CalendarCheck,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleMinus,
  CircleX,
  CloudCheck,
  CloudUpload,
  Eye,
  Info,
  Search,
  Smartphone,
  TriangleAlert,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { CalendarStatus } from "../features/calendar/domain.ts";

export interface StatusPresentation {
  readonly tone: StatusTone;
  readonly icon: LucideIcon;
  readonly label: MessageKey;
}

/** The web's tone icon set (`ToneIcon`): one icon per tone for every registry domain. */
const TONE_ICON: Readonly<Record<StatusTone, LucideIcon>> = {
  success: CircleCheck,
  warning: TriangleAlert,
  critical: CircleAlert,
  info: Info,
  neutral: CircleMinus,
};

/** Tone and label of any registry state (#448), with the tone's icon; unknown reads neutral. */
export function statusPresentation(domain: StatusDomain, state: string): StatusPresentation {
  const status = statusOf(domain, state) ?? UNKNOWN_STATUS;
  return { tone: status.tone, icon: TONE_ICON[status.tone], label: status.labelKey };
}

/**
 * D4 (#373): P28, P29 and P33 show courier records with one icon per state, so no two
 * statuses share both tone and icon. Tone and label come from the registry (`courierRecord`).
 */
const COURIER_ICON: Readonly<Record<CalendarStatus, LucideIcon>> = {
  pending: Smartphone,
  sending: CloudUpload,
  error: CircleAlert,
  sent: CloudCheck,
  in_review: Search,
  rejected: CircleX,
  reviewed: BadgeCheck,
  voided: Ban,
  observed: Eye,
  scheduled: CalendarClock,
  done: CalendarCheck,
  missed: TriangleAlert,
  unconfirmed: CircleHelp,
};

function courierStatus(status: CalendarStatus): StatusPresentation {
  const { tone, labelKey } = STATUS_REGISTRY.courierRecord[status];
  return { tone, icon: COURIER_ICON[status], label: labelKey };
}

export const STATUS_PRESENTATION: Readonly<Record<CalendarStatus, StatusPresentation>> =
  Object.fromEntries(
    (Object.keys(COURIER_ICON) as CalendarStatus[]).map((status) => [
      status,
      courierStatus(status),
    ]),
  ) as Record<CalendarStatus, StatusPresentation>;

/** Rows that need the courier's attention link to the inbox (P28), where the actions live. */
export const INBOX_STATUSES: readonly CalendarStatus[] = ["rejected", "error", "in_review"];
