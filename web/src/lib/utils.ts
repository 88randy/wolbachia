import { createCn } from "cn/config";

/**
 * Class merging that knows the kit's token font sizes (`text-label`, `text-caption`), so they
 * are not mistaken for text colors and dropped when combined with `text-ink-2` and the like.
 */
export const cn = createCn({
  extend: { classGroups: { "font-size": [{ text: ["label", "caption"] }] } },
});
