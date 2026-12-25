// The keys `./chat/cards` names for the places "always" is kept in: the phone reads them with its
// own catalog (`src/lib/i18n.ts`).

export type Key = string;

/** The road's own words (./night/paint) are the desktop's: the phone draws none of them. */
export const t = (key: Key, _params?: Record<string, string | number>): string => key;
