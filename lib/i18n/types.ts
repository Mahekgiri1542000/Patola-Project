/** A translation of an English dictionary: any key may be missing and then falls back to English. */
export type Tr<E> = Partial<Record<keyof E, string>>;

export type Dict = Record<string, string>;

export type LanguageInfo = {
  code: string;
  name: string; // English name, e.g. "Marathi"
  native: string; // own name, e.g. "मराठी"
  dir: "ltr" | "rtl";
  latin: boolean; // Latin script: keeps the site's wide letter-spacing
};

/** t("key") or t("key", { n: 3 }) for "{n}" placeholders, or t("key", "fallback text"). */
export type T = (key: string, vars?: Record<string, string | number> | string) => string;
