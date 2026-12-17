// Places where employers generally may NOT ask about (or rely on) a person's
// salary history. This is a practical guide for the demo, not legal advice:
// rules change, and some apply only to public employers or above a headcount.
// HR can always edit the email before it goes out.

export const COUNTRIES: { code: string; name: string }[] = [
  { code: "GB", name: "United Kingdom" },
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "IE", name: "Ireland" },
  { code: "DE", name: "Germany" },
  { code: "NL", name: "Netherlands" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "QA", name: "Qatar" },
  { code: "PK", name: "Pakistan" },
  { code: "IN", name: "India" },
  { code: "BD", name: "Bangladesh" },
  { code: "NG", name: "Nigeria" },
  { code: "ZA", name: "South Africa" },
  { code: "KE", name: "Kenya" },
  { code: "PH", name: "Philippines" },
  { code: "SG", name: "Singapore" },
  { code: "MY", name: "Malaysia" },
  { code: "NZ", name: "New Zealand" },
  { code: "OTHER", name: "Other" },
];

export function countryName(code: string) {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

// US states / territories with statewide salary-history bans covering private employers.
const US_RESTRICTED = new Set(
  [
    "California",
    "Colorado",
    "Connecticut",
    "Delaware",
    "District of Columbia",
    "Hawaii",
    "Illinois",
    "Maine",
    "Maryland",
    "Massachusetts",
    "Minnesota",
    "Nevada",
    "New Jersey",
    "New York",
    "Oregon",
    "Puerto Rico",
    "Rhode Island",
    "Vermont",
    "Washington",
    "Alabama",
  ].map((s) => s.toLowerCase()),
);

// Province-level rules in Canada.
const CA_RESTRICTED = new Set(["prince edward island", "newfoundland and labrador"]);

export type SalaryRule = { allowed: boolean; reason: string };

export function salaryHistoryRule(country: string, region: string): SalaryRule {
  const r = region.trim().toLowerCase();
  if (country === "US") {
    if (!r) {
      return {
        allowed: false,
        reason:
          "US candidate with no state given. Many US states ban salary-history questions, so the salary question is left out to be safe.",
      };
    }
    if (US_RESTRICTED.has(r)) {
      return {
        allowed: false,
        reason: `${region} bans employers from asking about a candidate's salary history, so the salary question has been left out.`,
      };
    }
  }
  if (country === "CA" && CA_RESTRICTED.has(r)) {
    return {
      allowed: false,
      reason: `${region} restricts salary-history questions, so the salary question has been left out.`,
    };
  }
  return { allowed: true, reason: "" };
}
