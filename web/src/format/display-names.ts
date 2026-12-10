/**
 * Country and language names from the browser's CLDR data (`Intl.DisplayNames`), so a new
 * registry country or locale needs no catalog key. Unknown codes fall back to the code itself.
 */
const cache = new Map<string, Intl.DisplayNames>();

function displayNames(locale: string, type: "region" | "language"): Intl.DisplayNames {
  const id = `${type}:${locale}`;
  let names = cache.get(id);
  if (!names) {
    names = new Intl.DisplayNames([locale], { type, fallback: "code" });
    cache.set(id, names);
  }
  return names;
}

/** "México" for `MX` in es-MX. */
export function countryName(code: string, locale: string): string {
  try {
    return displayNames(locale, "region").of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Español de México" for `es-MX` in es-MX: capitalized, since Spanish writes names in lower case. */
export function languageName(tag: string, locale: string): string {
  try {
    const name = displayNames(locale, "language").of(tag) ?? tag;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return tag;
  }
}
