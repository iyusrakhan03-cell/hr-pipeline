import type { Candidate, EmailTemplate, Job, PreviousEmployer } from "./types";
import { salaryHistoryRule } from "./salaryRules";

export const COMPANY_NAME = process.env.COMPANY_NAME || "Harbor & Co";
export const HR_NAME = process.env.HR_SENDER_NAME || "The Talent Team";

export const PLACEHOLDERS: { key: string; help: string }[] = [
  { key: "candidate_name", help: "Candidate's full name" },
  { key: "candidate_first_name", help: "Candidate's first name" },
  { key: "job_title", help: "Role they applied for" },
  { key: "company_name", help: "Your company's name" },
  { key: "hr_name", help: "Signature name" },
  { key: "previous_company", help: "Previous employer (reference emails)" },
  { key: "contact_name", help: "Reference contact's full name" },
  { key: "contact_first_name", help: "Reference contact's first name" },
  { key: "previous_job_title", help: "Their job title at that company" },
  { key: "employment_dates", help: "Dates they worked there" },
  {
    key: "salary_question",
    help: "Salary question. Left out automatically where asking about salary history is illegal",
  },
];

export const DEFAULT_TEMPLATES: EmailTemplate[] = [
  // ---------- To candidates ----------
  {
    id: "tpl-received",
    name: "Application received",
    audience: "candidate",
    builtIn: true,
    subject: "We've received your application – {{job_title}}",
    body: `Hi {{candidate_first_name}},

Thank you for applying for the {{job_title}} role at {{company_name}}. We've received your application and our team is reviewing it now.

We aim to get back to every applicant within 5 working days. If your experience is a good match, we'll be in touch to arrange a short call.

Kind regards,
{{hr_name}}
{{company_name}}`,
  },
  {
    id: "tpl-screening",
    name: "Screening call invitation",
    audience: "candidate",
    builtIn: true,
    subject: "Quick call about the {{job_title}} role",
    body: `Hi {{candidate_first_name}},

Thanks again for your interest in {{company_name}}. We enjoyed reading your application and would like to set up a 20-minute introductory call to learn more about you.

Could you reply with two or three times that suit you over the next few days?

Best wishes,
{{hr_name}}`,
  },
  {
    id: "tpl-interview",
    name: "Interview invitation",
    audience: "candidate",
    builtIn: true,
    subject: "Interview invitation – {{job_title}} at {{company_name}}",
    body: `Hi {{candidate_first_name}},

Great news: we'd like to invite you to an interview for the {{job_title}} position.

Proposed time: [add date & time]
Format: [video call / in person at our office]
Length: about 45 minutes, with the hiring manager and a member of the team

Please reply to confirm, or let us know if another time works better.

Looking forward to speaking with you,
{{hr_name}}`,
  },
  {
    id: "tpl-documents",
    name: "Request for documents",
    audience: "candidate",
    builtIn: true,
    subject: "A few documents we need – {{job_title}}",
    body: `Hi {{candidate_first_name}},

To keep your application moving, could you send us the following?

• A copy of a photo ID
• Proof of the right to work in the country of the role
• Copies of your highest qualification

You can simply reply to this email with the attachments.

Thank you,
{{hr_name}}`,
  },
  {
    id: "tpl-ref-notice",
    name: "Letting candidate know we're checking references",
    audience: "candidate",
    builtIn: true,
    subject: "Next step: reference checks",
    body: `Hi {{candidate_first_name}},

Thank you for your time during the interview process. You've reached the final stage for the {{job_title}} role.

As you agreed on your application form, we'll now contact the referees you gave us. If there's anyone you'd like us to speak to first, or anything we should know before we reach out, just reply here.

Best regards,
{{hr_name}}`,
  },
  {
    id: "tpl-offer",
    name: "Job offer",
    audience: "candidate",
    builtIn: true,
    subject: "Offer of employment – {{job_title}}",
    body: `Dear {{candidate_first_name}},

We're delighted to offer you the position of {{job_title}} at {{company_name}}.

Salary: [add amount]
Start date: [add date]
Location / working pattern: [add details]

Your formal contract will follow separately. Please reply to let us know if you accept, or if you'd like to discuss anything.

Congratulations, and welcome aboard!

{{hr_name}}
{{company_name}}`,
  },
  {
    id: "tpl-reject",
    name: "Polite rejection",
    audience: "candidate",
    builtIn: true,
    subject: "Your application for {{job_title}}",
    body: `Hi {{candidate_first_name}},

Thank you for the time you put into applying for the {{job_title}} role at {{company_name}}.

After careful consideration, we've decided to move forward with other candidates whose experience more closely matches what we need right now. This was not an easy decision.

We'd be happy to keep your details on file for future roles. We wish you every success.

Kind regards,
{{hr_name}}`,
  },

  // ---------- To previous employers ----------
  {
    id: "tpl-ref-standard",
    name: "Reference request (standard)",
    audience: "reference",
    builtIn: true,
    subject: "Reference request for {{candidate_name}}",
    body: `Dear {{contact_first_name}},

I hope you're well. {{candidate_name}} has applied for the role of {{job_title}} at {{company_name}} and has given us your details as a referee from their time at {{previous_company}}. They have given their consent for us to contact you.

We'd be very grateful if you could help with a few short questions:

1. Can you confirm their job title ({{previous_job_title}}) and the dates they worked with you ({{employment_dates}})?
2. What were their main responsibilities?
3. How would you describe their work quality, reliability and teamwork?
4. Why did they leave {{previous_company}}?
5. Would you employ them again?

A short reply to this email is perfect, or let me know a good time for a 10-minute call.
{{salary_question}}
Everything you share will be kept confidential and used only for this recruitment decision.

Thank you very much for your time,
{{hr_name}}
{{company_name}}`,
  },
  {
    id: "tpl-ref-full",
    name: "Full employment verification (incl. salary)",
    audience: "reference",
    builtIn: true,
    subject: "Employment verification – {{candidate_name}} ({{previous_company}})",
    body: `Dear {{contact_first_name}},

{{candidate_name}} is in the final stage of our hiring process for {{job_title}} at {{company_name}}. They listed you as their contact at {{previous_company}} and have consented to us requesting a full employment reference.

Could you please confirm or comment on the following?

EMPLOYMENT DETAILS
• Job title(s) held: (they told us: {{previous_job_title}})
• Start and end dates: (they told us: {{employment_dates}})
• Full-time / part-time / contract?
• Who did they report to, and did they manage anyone?
{{salary_question}}
PERFORMANCE
• Main duties and responsibilities
• Strengths, and any areas for development
• Attendance and punctuality
• Any disciplinary matters we should be aware of?

LEAVING
• Reason for leaving
• Was proper notice given?
• Would you re-employ them? (Yes / No / With reservations)

Feel free to reply to this email, or suggest a short call if that's easier.

All information will be treated as confidential.

With thanks,
{{hr_name}}
{{company_name}}`,
  },
  {
    id: "tpl-ref-followup",
    name: "Reference follow-up (no reply yet)",
    audience: "reference",
    builtIn: true,
    subject: "Following up: reference for {{candidate_name}}",
    body: `Dear {{contact_first_name}},

I'm following up on my earlier email about a reference for {{candidate_name}}, who worked at {{previous_company}} as {{previous_job_title}}.

I know you're busy. Even a two-line reply confirming their dates of employment and whether you'd re-hire them would help us greatly. Alternatively, I'm happy to do a quick 5-minute call at a time that suits you.

Many thanks,
{{hr_name}}
{{company_name}}`,
  },
];

const SALARY_BLOCK_STANDARD = `
6. For our records, could you confirm their basic salary (and any regular bonus or allowances) when they left?
`;
const SALARY_BLOCK_FULL = `
PAY (for verification)
• Basic salary at the time of leaving
• Any regular bonus, commission or allowances
`;

function firstName(full: string) {
  return full.trim().split(/\s+/)[0] ?? full;
}

function fmtMonth(ym: string) {
  if (!ym || ym === "present") return "present";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export type RenderResult = {
  subject: string;
  body: string;
  salaryOmitted: boolean;
  salaryReason: string;
};

export function renderTemplate(
  tpl: { subject: string; body: string; id?: string },
  candidate: Candidate,
  job: Job | undefined,
  employer?: PreviousEmployer,
  brand: { companyName: string; hrName: string } = { companyName: COMPANY_NAME, hrName: HR_NAME },
): RenderResult {
  const rule = salaryHistoryRule(candidate.country, candidate.region);
  const usesSalary = tpl.body.includes("{{salary_question}}");
  const salaryBlock =
    tpl.id === "tpl-ref-full" ? SALARY_BLOCK_FULL : SALARY_BLOCK_STANDARD;

  const values: Record<string, string> = {
    candidate_name: candidate.name,
    candidate_first_name: firstName(candidate.name),
    job_title: job?.title ?? "the role",
    company_name: brand.companyName,
    hr_name: brand.hrName,
    previous_company: employer?.company ?? "[previous company]",
    contact_name: employer?.contactName ?? "[contact name]",
    contact_first_name: employer ? firstName(employer.contactName) : "[contact]",
    previous_job_title: employer?.jobTitle ?? "[job title]",
    employment_dates: employer
      ? `${fmtMonth(employer.startDate)} – ${fmtMonth(employer.endDate)}`
      : "[dates]",
    salary_question: rule.allowed ? salaryBlock : "",
  };

  const fill = (s: string) =>
    s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) =>
      k in values ? values[k] : m,
    );

  return {
    subject: fill(tpl.subject),
    body: fill(tpl.body).replace(/\n{3,}/g, "\n\n"),
    salaryOmitted: usesSalary && !rule.allowed,
    salaryReason: usesSalary && !rule.allowed ? rule.reason : "",
  };
}

export { fmtMonth };
