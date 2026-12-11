/**
 * Quote form field limits, shared by the form (maxLength and the pre-submit check) and the API
 * (zod schema), so the browser never accepts a value the server will reject.
 */
export const QUOTE_LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  town: 80,
  details: 5000,
} as const;

export type QuoteField = keyof typeof QUOTE_LIMITS;

export const QUOTE_LABELS: Record<QuoteField, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  town: "Town",
  details: "Details",
};

/** Plain-language message for a value over its limit. */
export const tooLongMessage = (field: QuoteField, length: number) =>
  `${QUOTE_LABELS[field]} is too long: ${length.toLocaleString("en-US")} characters, the limit is ${QUOTE_LIMITS[field].toLocaleString("en-US")}.`;
