/**
 * @wolbachia/i18n: shared message catalogs for mobile and web.
 * Clients translate by key; the API never returns user-facing text.
 */
import { en } from "./locales/en/index.ts";
import { esMX } from "./locales/es-MX/index.ts";
import type { MessageKey } from "./locales/es-MX/index.ts";

export type { MessageKey } from "./locales/es-MX/index.ts";

/**
 * Locale registry: one line per locale, its BCP 47 tag and its catalog folder. Adding a locale is
 * one `src/locales/<tag>/` folder plus one line here, then `npm run generate` (the backend reads
 * the generated list to validate organization languages).
 */
const registry = {
  "es-MX": esMX,
  en,
};

/** Supported locales. */
export type Locale = keyof typeof registry;

/** Every registered locale, in registry order. */
export const LOCALES = Object.keys(registry) as Locale[];

/** Locale used when the user has not chosen one. */
export const defaultLocale: Locale = "es-MX";

/** Message text by locale and key. Placeholders are written `{name}`. */
export const messages: Readonly<Record<Locale, Readonly<Record<MessageKey, string>>>> = registry;

export { STATUS_REGISTRY, statusLabelKey, statusOf, UNKNOWN_STATUS } from "./status.ts";
export type { StatusDomain, StatusOf, StatusPresentation, StatusTone } from "./status.ts";
