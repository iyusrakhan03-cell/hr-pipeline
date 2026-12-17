import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { COUNTRIES, countryName } from "./salaryRules";
import type { Candidate, Job } from "./types";

// Claude powers two features: reading an uploaded CV to pre-fill the application
// form, and writing a short summary of each candidate for HR. Both need
// ANTHROPIC_API_KEY. Without it the app falls back to simple rule-based versions.

const MODEL = "claude-opus-5-5";

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function anthropic() {
  client ??= new Anthropic();
  return client;
}

/* ----------------------------- CV extraction ----------------------------- */

const CvSchema = z.object({
  name: z.string().describe("Candidate's full name, or empty string"),
  email: z.string(),
  phone: z.string(),
  linkedin: z.string(),
  city: z.string(),
  region: z.string().describe("State / province / region, or empty string"),
  countryCode: z.string().describe(`ISO-2 code from this list, or empty string: ${COUNTRIES.map((c) => c.code).join(",")}`),
  yearsExperience: z.number().describe("Total years of professional experience, whole number, 0 if unclear"),
  summary: z.string().describe("2–3 sentence professional summary written in first person, based only on the CV"),
  skills: z.array(z.string()).describe("Up to 10 key skills"),
  education: z.array(z.string()).describe("One line per qualification, e.g. 'BSc Accounting – University of X, 2019'"),
  employers: z
    .array(
      z.object({
        company: z.string(),
        jobTitle: z.string(),
        startDate: z.string().describe("YYYY-MM or empty string"),
        endDate: z.string().describe("YYYY-MM, 'present', or empty string"),
        contactName: z.string().describe("Referee / manager name at this company if the CV lists one, else empty"),
        contactTitle: z.string(),
        contactEmail: z.string(),
        contactPhone: z.string(),
      }),
    )
    .describe("Most recent first, at most 3"),
});

export type CvExtract = z.infer<typeof CvSchema>;

export async function extractCvWithAi(cvText: string): Promise<CvExtract> {
  const res = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(CvSchema) },
    system:
      "You extract structured data from CVs/resumes so a job application form can be pre-filled. " +
      "Only use information that is in the CV. Leave a field empty rather than guessing. Dates must be YYYY-MM.",
    messages: [{ role: "user", content: `<cv>\n${cvText}\n</cv>\n\nExtract the application details from this CV.` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("The AI could not read this CV.");
  const out = res.parsed_output;
  out.employers = out.employers.slice(0, 3);
  if (!COUNTRIES.some((c) => c.code === out.countryCode)) out.countryCode = "";
  return out;
}

/** No-AI fallback: pull out the obvious bits with patterns. */
export function extractCvBasic(cvText: string): Partial<CvExtract> {
  const email = cvText.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? "";
  const phone = cvText.match(/\+?\d[\d\s().-]{7,}\d/)?.[0]?.trim() ?? "";
  const linkedin = cvText.match(/linkedin\.com\/in\/[\w-]+/i)?.[0] ?? "";
  const firstLine = cvText.split("\n").map((l) => l.trim()).find((l) => l && l.length < 50 && !l.includes("@")) ?? "";
  const name = /^[A-Za-z][A-Za-z'.-]+(\s[A-Za-z][A-Za-z'.-]+){1,3}$/.test(firstLine) ? firstLine : "";
  return { name, email, phone, linkedin };
}

/* --------------------------- Candidate summary --------------------------- */

function profileText(c: Candidate, job?: Job) {
  const p = c.preferences;
  return [
    `Role applied for: ${job?.title ?? c.jobSlug} (${job?.location ?? ""})`,
    `Location: ${[c.city, c.region, countryName(c.country)].filter(Boolean).join(", ")}`,
    `Current title: ${c.currentTitle}; years of experience: ${c.yearsExperience}`,
    `Preferences: expected salary ${p.currency} ${p.expectedSalary || "not given"}; ${p.workMode}; ${p.employmentType}; preferred location ${p.preferredLocation || "-"}; notice ${p.noticePeriod || "-"}; relocate: ${p.willingToRelocate ? "yes" : "no"}`,
    `Employment history:\n${c.previousEmployers.map((e) => `- ${e.jobTitle} at ${e.company} (${e.startDate || "?"} to ${e.endDate || "?"})`).join("\n")}`,
    `CV summary: ${c.cv.summary}`,
    `CV highlights:\n${c.cv.experience.flatMap((x) => x.bullets.map((b) => `- ${b} (${x.company})`)).join("\n")}`,
    `Skills: ${c.cv.skills.join(", ")}`,
    `Education: ${c.cv.education.join("; ")}`,
    c.cvText ? `Full CV text:\n${c.cvText}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function summarizeWithAi(c: Candidate, job?: Job): Promise<string> {
  const res = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system:
      "You help an HR team skim job applications. Write a short, neutral summary of one candidate for the role they applied for.\n" +
      "Format: exactly 4 lines, each starting with a bold label and no other markdown:\n" +
      "**Experience:** …\n**Strengths for this role:** …\n**Practical points:** salary expectation, notice period, location / work mode, relocation\n**Worth checking:** gaps, unclear dates, or claims to verify at reference stage (say 'Nothing obvious' if none)\n" +
      "Base everything only on the information given. Never comment on or infer age, gender, ethnicity, nationality, religion, disability, family status or any other protected characteristic, and don't use the person's name or country as a signal of ability. Keep each line under 30 words.",
    messages: [{ role: "user", content: `<candidate>\n${profileText(c, job)}\n</candidate>` }],
  });
  if (res.stop_reason === "refusal") throw new Error("The AI declined to summarise this candidate.");
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  if (!text) throw new Error("Empty summary");
  return text;
}

/** No-AI fallback summary built straight from the form fields. */
export function summarizeBasic(c: Candidate, job?: Job): string {
  const p = c.preferences;
  const last = c.previousEmployers[0];
  return [
    `**Experience:** ${c.yearsExperience ? `${c.yearsExperience} years` : "Experience not stated"}${last ? `, most recently ${last.jobTitle || "working"} at ${last.company}` : ""}.`,
    `**Strengths for this role:** ${c.cv.skills.slice(0, 5).join(", ") || "No skills listed"}.`,
    `**Practical points:** expects ${p.expectedSalary ? `${p.currency} ${p.expectedSalary}` : "salary not given"}; notice ${p.noticePeriod || "not given"}; wants ${p.workMode.toLowerCase()}${p.willingToRelocate ? ", open to relocating" : ""}.`,
    `**Worth checking:** ${c.cvFile || c.cv.summary ? "Verify dates and duties with referees" : "No CV details provided"} (applied for ${job?.title ?? "the role"}).`,
  ].join("\n");
}
