// Demo data: 5 open roles and 20 fictional candidates spread across the pipeline.
// All people, companies and emails are made up. Email domains end in
// ".example", which can never receive mail, so the demo can't email a real person.

import type { Candidate, Db, EmailLog, Job, Settings, Stage } from "./types";
import { DEFAULT_TEMPLATES, renderTemplate } from "./templates";
import { summarizeBasic } from "./ai";

export const SEED_JOBS: Job[] = [
  { slug: "marketing-manager", title: "Marketing Manager", department: "Marketing", location: "Hybrid", open: true },
  { slug: "senior-accountant", title: "Senior Accountant", department: "Finance", location: "On-site", open: true },
  { slug: "sales-executive", title: "Sales Executive", department: "Sales", location: "On-site", open: true },
  { slug: "software-engineer", title: "Software Engineer", department: "Engineering", location: "Remote", open: true },
  { slug: "hr-coordinator", title: "HR Coordinator", department: "People", location: "Hybrid", open: true },
];

type Emp = [company: string, title: string, start: string, end: string, contact: string, contactTitle: string, phone: string];

type Raw = {
  name: string;
  country: string;
  region: string;
  city: string;
  job: string;
  stage: Stage;
  source: string;
  title: string;
  yrs: number;
  salary: string;
  cur: string;
  mode: Candidate["preferences"]["workMode"];
  type?: Candidate["preferences"]["employmentType"];
  loc: string;
  notice: string;
  relocate: boolean;
  emps: Emp[];
  summary: string;
  bullets: string[][];
  edu: string[];
  skills: string[];
  notes?: string[];
  daysAgo: number;
};

const RAW: Raw[] = [
  {
    name: "Sarah Khan", country: "GB", region: "England", city: "Manchester", job: "marketing-manager", stage: "applied", source: "LinkedIn",
    title: "Senior Marketing Executive", yrs: 7, salary: "52,000", cur: "GBP", mode: "Hybrid", loc: "Manchester / Remote", notice: "1 month", relocate: false,
    emps: [
      ["Northpeak Retail", "Senior Marketing Executive", "2021-03", "present", "Helen Ward", "Head of Marketing", "+44 161 555 0142"],
      ["Bluefin Media", "Marketing Executive", "2018-06", "2021-02", "Tom Ashby", "Marketing Director", "+44 161 555 0199"],
    ],
    summary: "Data-driven marketer with 7 years in retail and media, leading multichannel campaigns with budgets up to £400k.",
    bullets: [["Grew email revenue 38% in 18 months", "Managed a team of 3 and two agencies"], ["Launched the brand's first TikTok channel (60k followers)", "Ran weekly paid-social reporting"]],
    edu: ["BA Marketing – University of Leeds, 2017", "CIM Diploma in Professional Marketing"], skills: ["Campaign strategy", "HubSpot", "GA4", "Paid social", "Copywriting"], daysAgo: 0,
  },
  {
    name: "James O'Connor", country: "IE", region: "Leinster", city: "Dublin", job: "software-engineer", stage: "applied", source: "Company website",
    title: "Full-Stack Developer", yrs: 5, salary: "75,000", cur: "EUR", mode: "Remote", loc: "Remote (EU)", notice: "1 month", relocate: false,
    emps: [["Lumen Fintech", "Full-Stack Developer", "2022-01", "present", "Aoife Byrne", "Engineering Manager", "+353 1 555 0110"]],
    summary: "Full-stack engineer (TypeScript, React, Node, Postgres) building payment dashboards used by 40k merchants.",
    bullets: [["Cut dashboard load time from 4s to 900ms", "Led migration from REST to typed tRPC endpoints"]],
    edu: ["BSc Computer Science – Trinity College Dublin, 2019"], skills: ["TypeScript", "React", "Node.js", "PostgreSQL", "AWS"], daysAgo: 1,
  },
  {
    name: "Ayesha Siddiqui", country: "PK", region: "Punjab", city: "Lahore", job: "senior-accountant", stage: "applied", source: "Indeed",
    title: "Accountant", yrs: 6, salary: "350,000 / month", cur: "PKR", mode: "On-site", loc: "Lahore", notice: "2 months", relocate: true,
    emps: [
      ["Crescent Textiles Ltd", "Accountant", "2020-08", "present", "Imran Qureshi", "Finance Manager", "+92 42 555 0123"],
      ["Shah & Co. Chartered Accountants", "Audit Associate", "2018-01", "2020-07", "Farah Malik", "Audit Partner", "+92 42 555 0177"],
    ],
    summary: "ACCA-qualified accountant with audit and in-house experience; owns month-end close for a 1,200-staff manufacturer.",
    bullets: [["Reduced month-end close from 9 to 5 days", "Prepared IFRS statements for group consolidation"], ["Audited 15+ clients in manufacturing and retail"]],
    edu: ["ACCA Member, 2021", "B.Com – University of the Punjab, 2017"], skills: ["IFRS", "SAP FICO", "Excel (advanced)", "Month-end close", "Tax filing"], daysAgo: 1,
  },
  {
    name: "Daniel Mensah", country: "GB", region: "England", city: "London", job: "sales-executive", stage: "applied", source: "Referral",
    title: "Business Development Rep", yrs: 3, salary: "38,000 + commission", cur: "GBP", mode: "On-site", loc: "London", notice: "2 weeks", relocate: false,
    emps: [["Clearwave Telecom", "Business Development Rep", "2022-09", "present", "Priya Nair", "Sales Team Lead", "+44 20 5550 1188"]],
    summary: "Target-driven BDR, 118% of quota in 2025, strong at outbound prospecting into SMEs.",
    bullets: [["Booked 40+ qualified meetings per month", "Top performer Q2 and Q4 2025"]],
    edu: ["BSc Business Management – University of Kent, 2022"], skills: ["Outbound prospecting", "Salesforce", "Cold calling", "Negotiation"], daysAgo: 2,
  },
  {
    name: "Priya Raman", country: "IN", region: "Karnataka", city: "Bengaluru", job: "software-engineer", stage: "screening", source: "LinkedIn",
    title: "Backend Engineer", yrs: 6, salary: "32 LPA", cur: "INR", mode: "Remote", loc: "Remote", notice: "60 days", relocate: false,
    emps: [
      ["Kitewing Logistics", "Backend Engineer II", "2021-05", "present", "Arjun Mehta", "Engineering Lead", "+91 80 5550 2211"],
      ["Sparrow Labs", "Software Engineer", "2019-07", "2021-04", "Divya Kulkarni", "CTO", "+91 80 5550 3344"],
    ],
    summary: "Backend engineer specialising in high-throughput Go and Python services; designed a routing engine handling 2M events/day.",
    bullets: [["Designed event pipeline on Kafka (2M events/day)", "Mentored 4 junior engineers"], ["Built the first version of the public REST API"]],
    edu: ["B.Tech Computer Science – NIT Trichy, 2019"], skills: ["Go", "Python", "Kafka", "PostgreSQL", "Kubernetes"], notes: ["Strong system design answers in initial chat. Book a screening call."], daysAgo: 4,
  },
  {
    name: "Michael Torres", country: "US", region: "Texas", city: "Austin", job: "sales-executive", stage: "screening", source: "Indeed",
    title: "Account Executive", yrs: 5, salary: "70,000 base + OTE", cur: "USD", mode: "On-site", loc: "Austin, TX", notice: "2 weeks", relocate: false,
    emps: [["Lonestar SaaS Inc.", "Account Executive", "2021-02", "present", "Rachel Kim", "VP Sales", "+1 512 555 0134"]],
    summary: "Mid-market AE closing $1.2M ARR in 2025; full-cycle sales from discovery to contract.",
    bullets: [["Closed $1.2M new ARR in 2025 (112% of quota)", "Shortened average sales cycle by 3 weeks"]],
    edu: ["BBA Marketing – Texas State University, 2020"], skills: ["Full-cycle sales", "HubSpot", "MEDDICC", "Demos"], daysAgo: 5,
  },
  {
    name: "Fatima Al-Mansoori", country: "AE", region: "Dubai", city: "Dubai", job: "hr-coordinator", stage: "screening", source: "Company website",
    title: "HR Assistant", yrs: 3, salary: "14,000 / month", cur: "AED", mode: "Hybrid", loc: "Dubai", notice: "1 month", relocate: false,
    emps: [["Gulfstar Hospitality Group", "HR Assistant", "2022-04", "present", "Omar Haddad", "HR Manager", "+971 4 555 0166"]],
    summary: "HR generalist support for a 600-staff hospitality group: onboarding, visas, payroll inputs and HRIS admin.",
    bullets: [["Onboarded 150+ staff per year", "Introduced digital onboarding checklist in BambooHR"]],
    edu: ["BA Human Resource Management – Zayed University, 2021", "CIPD Level 3"], skills: ["Onboarding", "BambooHR", "Visa processing", "Arabic & English"], daysAgo: 6,
  },
  {
    name: "Liam Chen", country: "CA", region: "Ontario", city: "Toronto", job: "marketing-manager", stage: "screening", source: "LinkedIn",
    title: "Growth Marketing Lead", yrs: 8, salary: "105,000", cur: "CAD", mode: "Hybrid", loc: "Toronto", notice: "3 weeks", relocate: false,
    emps: [["Mapleleaf Commerce", "Growth Marketing Lead", "2020-10", "present", "Jessica Morin", "CMO", "+1 416 555 0128"]],
    summary: "Growth marketer who built the acquisition engine for a D2C brand from $2M to $11M revenue.",
    bullets: [["Scaled paid acquisition 5x at flat CAC", "Built experimentation programme (60 tests/yr)"]],
    edu: ["BCom – University of Toronto, 2017"], skills: ["Growth", "Paid search", "Experimentation", "SQL", "Looker"], daysAgo: 7,
  },
  {
    name: "Emily Watson", country: "US", region: "New York", city: "New York", job: "senior-accountant", stage: "interview", source: "Referral",
    title: "Staff Accountant", yrs: 5, salary: "95,000", cur: "USD", mode: "Hybrid", loc: "New York, NY", notice: "2 weeks", relocate: false,
    emps: [
      ["Hudson & Pine LLP", "Staff Accountant", "2021-06", "present", "Mark Feldman", "Controller", "+1 212 555 0155"],
      ["Brightline Audit Partners", "Audit Associate", "2019-09", "2021-05", "Nina Patel", "Audit Manager", "+1 212 555 0190"],
    ],
    summary: "CPA with Big-4-style audit background, now running GL, reconciliations and revenue recognition (ASC 606).",
    bullets: [["Owns reconciliations for 40 bank accounts", "Implemented NetSuite revenue schedules"], ["Audited mid-size financial services clients"]],
    edu: ["CPA (NY), 2021", "BS Accounting – Baruch College, 2019"], skills: ["US GAAP", "ASC 606", "NetSuite", "Reconciliations"],
    notes: ["Screening call went well. Very clear communicator.", "Interview booked with Finance Director for Thursday."], daysAgo: 10,
  },
  {
    name: "Ahmed Raza", country: "PK", region: "Sindh", city: "Karachi", job: "sales-executive", stage: "interview", source: "LinkedIn",
    title: "Senior Sales Officer", yrs: 7, salary: "280,000 / month", cur: "PKR", mode: "On-site", loc: "Karachi", notice: "1 month", relocate: true,
    emps: [["Indus Pharma Distributors", "Senior Sales Officer", "2019-03", "present", "Kamran Sheikh", "Regional Sales Manager", "+92 21 555 0188"]],
    summary: "B2B sales professional managing 120 pharmacy and hospital accounts across Karachi.",
    bullets: [["Grew territory revenue 45% over 3 years", "Won 2 national sales awards"]],
    edu: ["BBA – IBA Karachi, 2018"], skills: ["Key accounts", "Territory planning", "Negotiation", "Urdu & English"], notes: ["Impressive numbers. Verify the awards at reference stage."], daysAgo: 12,
  },
  {
    name: "Chloe Martin", country: "AU", region: "New South Wales", city: "Sydney", job: "hr-coordinator", stage: "interview", source: "Indeed",
    title: "People & Culture Coordinator", yrs: 4, salary: "82,000", cur: "AUD", mode: "Hybrid", loc: "Sydney", notice: "4 weeks", relocate: false,
    emps: [["Harbourside Health", "People & Culture Coordinator", "2022-02", "present", "Grace Liu", "People & Culture Manager", "+61 2 5550 1177"]],
    summary: "P&C coordinator for a 900-person healthcare provider; recruitment admin, HR reporting and engagement surveys.",
    bullets: [["Ran recruitment admin for 200 hires per year", "Built the monthly HR dashboard in Power BI"]],
    edu: ["Bachelor of Business (HRM) – UTS, 2021"], skills: ["Recruitment admin", "Workday", "Power BI", "Employee engagement"], daysAgo: 13,
  },
  {
    name: "Oluwaseun Adeyemi", country: "NG", region: "Lagos", city: "Lagos", job: "software-engineer", stage: "interview", source: "Company website",
    title: "Frontend Engineer", yrs: 4, salary: "4,000 / month", cur: "USD", mode: "Remote", loc: "Remote", notice: "1 month", relocate: false,
    emps: [["Eko Payments Ltd", "Frontend Engineer", "2022-03", "present", "Chidi Okafor", "Head of Engineering", "+234 1 555 0144"]],
    summary: "Frontend engineer building accessible, high-performance checkout experiences in React and Next.js.",
    bullets: [["Rebuilt checkout in Next.js (conversion +6%)", "Set up the company's component library"]],
    edu: ["BSc Computer Engineering – University of Lagos, 2021"], skills: ["React", "Next.js", "TypeScript", "Accessibility", "Testing"], daysAgo: 14,
  },
  {
    name: "Hannah Schmidt", country: "DE", region: "Berlin", city: "Berlin", job: "marketing-manager", stage: "reference_check", source: "LinkedIn",
    title: "Marketing Manager DACH", yrs: 9, salary: "78,000", cur: "EUR", mode: "Hybrid", loc: "Berlin", notice: "3 months", relocate: false,
    emps: [
      ["Spreeline Software GmbH", "Marketing Manager DACH", "2020-01", "2026-09", "Klaus Becker", "VP Marketing", "+49 30 5550 1234"],
      ["Rheinwerk Agentur", "Senior Campaign Manager", "2016-04", "2019-12", "Julia Hoffmann", "Managing Director", "+49 221 5550 987"],
    ],
    summary: "B2B SaaS marketing manager who led DACH go-to-market and a team of 5.",
    bullets: [["Built DACH pipeline from 0 to €6M", "Managed €1.2M annual budget"], ["Won 3 agency awards for B2B campaigns"]],
    edu: ["MA Communication – Universität der Künste Berlin, 2015"], skills: ["B2B SaaS", "ABM", "Team leadership", "German & English"],
    notes: ["Final interview: strong yes from hiring manager.", "Candidate consented to references. Send to both employers."], daysAgo: 18,
  },
  {
    name: "Carlos Rivera", country: "US", region: "California", city: "San Diego", job: "software-engineer", stage: "reference_check", source: "Referral",
    title: "Senior Software Engineer", yrs: 9, salary: "165,000", cur: "USD", mode: "Remote", loc: "Remote (US)", notice: "2 weeks", relocate: false,
    emps: [["Pacific Cloudworks", "Senior Software Engineer", "2019-08", "2026-10", "Sandra Lopez", "Director of Engineering", "+1 619 555 0171"]],
    summary: "Senior engineer and tech lead for a 6-person platform team; strong in distributed systems.",
    bullets: [["Led migration to Kubernetes with zero downtime", "Cut infrastructure cost 30%"]],
    edu: ["BS Computer Science – UC San Diego, 2017"], skills: ["Distributed systems", "Kubernetes", "Go", "Technical leadership"],
    notes: ["California candidate: the app automatically removes salary-history questions from reference emails."], daysAgo: 20,
  },
  {
    name: "Zainab Hussain", country: "SA", region: "Riyadh", city: "Riyadh", job: "senior-accountant", stage: "reference_check", source: "Indeed",
    title: "Senior Accountant", yrs: 8, salary: "18,000 / month", cur: "SAR", mode: "On-site", loc: "Riyadh", notice: "2 months", relocate: false,
    emps: [["Najd Construction Co.", "Senior Accountant", "2019-02", "present", "Faisal Al-Otaibi", "Chief Accountant", "+966 11 555 0155"]],
    summary: "Senior accountant for a construction group; project costing, VAT (ZATCA) and IFRS reporting.",
    bullets: [["Owns project cost reporting across 25 sites", "Led ZATCA e-invoicing roll-out"]],
    edu: ["SOCPA Fellow", "BSc Accounting – King Saud University, 2017"], skills: ["IFRS", "Project costing", "ZATCA VAT", "Oracle"], daysAgo: 21,
  },
  {
    name: "Ryan Patel", country: "GB", region: "England", city: "Birmingham", job: "sales-executive", stage: "offer", source: "LinkedIn",
    title: "Sales Executive", yrs: 4, salary: "35,000 + OTE 60,000", cur: "GBP", mode: "On-site", loc: "Birmingham", notice: "1 month", relocate: false,
    emps: [["Midlands Office Supplies", "Sales Executive", "2022-01", "present", "Karen Doyle", "Sales Manager", "+44 121 555 0133"]],
    summary: "Field and phone sales executive consistently above target in B2B office supplies.",
    bullets: [["127% of target in 2025", "Opened 60 new business accounts"]],
    edu: ["BA Business – Aston University, 2021"], skills: ["B2B sales", "Account management", "Pipedrive", "Presentations"],
    notes: ["References came back positive from Karen Doyle.", "Verbal offer accepted, written offer to send."], daysAgo: 25,
  },
  {
    name: "Maria Santos", country: "PH", region: "Metro Manila", city: "Manila", job: "hr-coordinator", stage: "offer", source: "Company website",
    title: "Recruitment Coordinator", yrs: 5, salary: "55,000 / month", cur: "PHP", mode: "Remote", loc: "Remote", notice: "30 days", relocate: false,
    emps: [["Islandreach BPO", "Recruitment Coordinator", "2021-01", "present", "Jose Reyes", "Talent Acquisition Manager", "+63 2 5550 1144"]],
    summary: "High-volume recruitment coordinator for a 3,000-seat BPO; scheduling, offers and onboarding.",
    bullets: [["Coordinated 1,000+ hires per year", "Cut time-to-hire from 21 to 12 days"]],
    edu: ["BS Psychology – University of Santo Tomas, 2020"], skills: ["High-volume hiring", "ATS admin", "Scheduling", "Onboarding"], daysAgo: 27,
  },
  {
    name: "Thomas Wright", country: "GB", region: "Scotland", city: "Edinburgh", job: "senior-accountant", stage: "hired", source: "Referral",
    title: "Senior Accountant", yrs: 10, salary: "58,000", cur: "GBP", mode: "Hybrid", loc: "Edinburgh", notice: "Started", relocate: false,
    emps: [["Forth Capital Partners", "Senior Accountant", "2018-05", "2026-11", "Alison Grant", "Financial Controller", "+44 131 555 0122"]],
    summary: "ACA-qualified senior accountant with 10 years in financial services.",
    bullets: [["Led statutory accounts for 12 group entities", "Implemented Xero across the group"]],
    edu: ["ACA – ICAEW, 2018", "MA Economics – University of Edinburgh, 2015"], skills: ["Statutory accounts", "Consolidation", "Xero", "VAT"],
    notes: ["Started 1 December 2026. Onboarding complete."], daysAgo: 45,
  },
  {
    name: "Aisha Bello", country: "KE", region: "Nairobi", city: "Nairobi", job: "marketing-manager", stage: "rejected", source: "Indeed",
    title: "Digital Marketing Officer", yrs: 2, salary: "250,000 / month", cur: "KES", mode: "Remote", loc: "Remote", notice: "1 month", relocate: false,
    emps: [["Savanna Foods Ltd", "Digital Marketing Officer", "2023-06", "present", "Peter Kamau", "Marketing Manager", "+254 20 555 0119"]],
    summary: "Digital marketer running social and email for a regional FMCG brand.",
    bullets: [["Grew Instagram audience to 85k", "Ran influencer campaigns across 3 markets"]],
    edu: ["BCom Marketing – Strathmore University, 2023"], skills: ["Social media", "Influencer marketing", "Canva", "Mailchimp"],
    notes: ["Good potential but too junior for a manager role. Keep on file for a future executive opening."], daysAgo: 16,
  },
  {
    name: "Noah Williams", country: "US", region: "Florida", city: "Miami", job: "hr-coordinator", stage: "rejected", source: "LinkedIn",
    title: "Office Administrator", yrs: 3, salary: "52,000", cur: "USD", mode: "On-site", loc: "Miami, FL", notice: "2 weeks", relocate: false,
    emps: [["Coral Bay Realty", "Office Administrator", "2022-07", "present", "Laura Bennett", "Office Manager", "+1 305 555 0162"]],
    summary: "Office administrator handling front desk, scheduling and basic HR paperwork for a 40-person firm.",
    bullets: [["Managed onboarding paperwork for new agents", "Ran office supplies and vendor contracts"]],
    edu: ["AA Business Administration – Miami Dade College, 2021"], skills: ["Administration", "Scheduling", "MS Office"],
    notes: ["Withdrew from process after accepting another offer."], daysAgo: 19,
  },
];

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20);
}

function emailFor(person: string, domain: string) {
  const parts = person.toLowerCase().replace(/[^a-z\s-]/g, "").split(/\s+/);
  return `${parts[0]}.${parts[parts.length - 1]}@${domain}`;
}

export function buildSeed(): Db {
  const now = Date.now();
  const candidates: Candidate[] = RAW.map((r, i) => {
    const created = new Date(now - r.daysAgo * 86400000 - i * 3600000).toISOString();
    return {
      id: `c${String(i + 1).padStart(3, "0")}`,
      createdAt: created,
      updatedAt: created,
      name: r.name,
      email: emailFor(r.name, "mail.example"),
      phone: r.emps[0][6].replace(/\d{4}$/, (d) => String((Number(d) + 31) % 10000).padStart(4, "0")),
      country: r.country,
      region: r.region,
      city: r.city,
      linkedin: `linkedin.com/in/${slug(r.name)}`,
      jobSlug: r.job,
      source: r.source,
      stage: r.stage,
      seen: r.stage !== "applied",
      currentTitle: r.title,
      yearsExperience: r.yrs,
      preferences: {
        expectedSalary: r.salary,
        currency: r.cur,
        workMode: r.mode,
        employmentType: r.type ?? "Full-time",
        preferredLocation: r.loc,
        noticePeriod: r.notice,
        willingToRelocate: r.relocate,
      },
      previousEmployers: r.emps.map((e, j) => ({
        id: `e${i + 1}-${j + 1}`,
        company: e[0],
        jobTitle: e[1],
        startDate: e[2],
        endDate: e[3],
        contactName: e[4],
        contactTitle: e[5],
        contactEmail: emailFor(e[4], `${slug(e[0])}.example`),
        contactPhone: e[6],
      })),
      referenceConsent: true,
      cv: {
        summary: r.summary,
        experience: r.emps.map((e, j) => ({
          company: e[0],
          title: e[1],
          period: `${e[2]} – ${e[3]}`,
          bullets: r.bullets[j] ?? [],
        })),
        education: r.edu,
        skills: r.skills,
      },
      stageHistory: synthHistory(r.stage, created, now),
      notes: (r.notes ?? []).map((text, k) => ({
        id: `n${i + 1}-${k + 1}`,
        at: new Date(new Date(created).getTime() + (k + 1) * 86400000).toISOString(),
        text,
      })),
    };
  });

  const db: Db = {
    version: 2,
    jobs: SEED_JOBS,
    candidates,
    templates: DEFAULT_TEMPLATES,
    emails: [],
    inbound: [],
    bookings: [],
    settings: defaultSettings(),
  };
  seedActivity(db, now);
  for (const c of db.candidates) {
    c.aiSummary = { text: summarizeBasic(c, db.jobs.find((j) => j.slug === c.jobSlug)), source: "basic", generatedAt: c.createdAt };
  }
  return db;
}

export function defaultSettings(): Settings {
  return {
    followUpEnabled: true,
    followUpDays: 3,
    autoAcknowledge: true,
    stageRules: {
      screening: { templateId: "tpl-screening", mode: "ask" },
      interview: { templateId: "tpl-interview", mode: "off" },
      reference_check: { templateId: "tpl-ref-notice", mode: "ask" },
      offer: { templateId: "tpl-offer", mode: "ask" },
      rejected: { templateId: "tpl-reject", mode: "ask" },
    },
  };
}

/** Fake but consistent stage history: evenly spaced steps from application to today. */
function synthHistory(stage: Stage, createdIso: string, now: number): Candidate["stageHistory"] {
  const order: Stage[] = ["applied", "screening", "interview", "reference_check", "offer", "hired"];
  const path: Stage[] =
    stage === "rejected" ? ["applied", "screening", "rejected"] : order.slice(0, order.indexOf(stage) + 1);
  const start = new Date(createdIso).getTime();
  const step = path.length > 1 ? ((now - start) * 0.85) / (path.length - 1) : 0;
  return path.map((s, i) => ({ stage: s, at: new Date(start + step * i).toISOString() }));
}

const iso = (now: number, days: number) => new Date(now + days * 86400000).toISOString();

/** A little history so replies, follow-ups, bookings and reports have something to show. */
function seedActivity(db: Db, now: number) {
  const byId = (id: string) => db.candidates.find((c) => c.id === id)!;
  const tpl = (id: string) => db.templates.find((t) => t.id === id)!;
  const brand = { companyName: "Harbor & Co", hrName: "The Talent Team" };
  let n = 0;

  function sent(cid: string, templateId: string, employerIdx: number | null, daysAgo: number, extra: Partial<EmailLog> = {}): EmailLog {
    const c = byId(cid);
    const job = db.jobs.find((j) => j.slug === c.jobSlug);
    const emp = employerIdx === null ? undefined : c.previousEmployers[employerIdx];
    const t = tpl(templateId);
    const r = renderTemplate(t, c, job, emp, brand);
    const log: EmailLog = {
      id: `mseed${++n}`,
      candidateId: c.id,
      audience: t.audience,
      toName: emp ? emp.contactName : c.name,
      toEmail: emp ? emp.contactEmail : c.email,
      company: emp?.company,
      employerId: emp?.id,
      subject: r.subject,
      body: r.body,
      templateName: t.name,
      status: "simulated",
      sentAt: iso(now, -daysAgo),
      messageId: `<seed${n}@hr-pipeline.local>`,
      kind: "manual",
      ...extra,
    };
    db.emails.push(log);
    return log;
  }

  function reply(log: EmailLog, daysAgo: number, body: string, read: boolean) {
    const at = iso(now, -daysAgo);
    log.repliedAt = at;
    if (log.followUp?.status === "scheduled") log.followUp = { ...log.followUp, status: "cancelled", reason: "Reply received" };
    db.inbound.push({
      id: `iseed${++n}`,
      candidateId: log.candidateId,
      replyToLogId: log.id,
      audience: log.audience,
      company: log.company,
      fromName: log.toName,
      fromEmail: log.toEmail,
      subject: `Re: ${log.subject}`,
      body,
      receivedAt: at,
      messageId: `<seedreply${n}@mail.example>`,
      read,
      simulated: true,
    });
  }

  // Hannah (Berlin): two reference requests. Klaus replied; Julia hasn't, and her follow-up is now due.
  const h1 = sent("c013", "tpl-ref-full", 0, 4, { followUp: { dueAt: iso(now, -1), status: "scheduled" } });
  reply(h1, 2,
    `Hi,\n\nHappy to help. Hannah worked with us from January 2020 to September 2026 as Marketing Manager DACH, full-time, reporting to me and managing a team of five.\n\nBasic salary on leaving was €76,000 plus a 10% annual bonus.\n\nShe was one of the strongest marketers I've worked with: very organised, great with the sales team, excellent attendance, no disciplinary issues. She left to look for a bigger leadership role. She gave full notice. We would absolutely re-employ her.\n\nBest regards,\nKlaus Becker`,
    false);
  sent("c013", "tpl-ref-full", 1, 4, { followUp: { dueAt: iso(now, -0.5), status: "scheduled" } });

  // Carlos (California): reference request sent yesterday; follow-up scheduled.
  sent("c014", "tpl-ref-standard", 0, 1, { followUp: { dueAt: iso(now, 2), status: "scheduled" } });

  // Zainab: request sent 2 days ago.
  sent("c015", "tpl-ref-standard", 0, 2, { followUp: { dueAt: iso(now, 1), status: "scheduled" } });

  // Ryan (offer stage): reference came back positive.
  const r1 = sent("c016", "tpl-ref-standard", 0, 9, { followUp: { dueAt: iso(now, -6), status: "scheduled" } });
  reply(r1, 8,
    `Hello,\n\nConfirming Ryan has been a Sales Executive with us since January 2022. He looks after around 80 business accounts and has beaten target every year. Reliable, well liked by customers, and a good team player. He's leaving for a bigger territory and we'd rehire him without hesitation.\n\nThanks,\nKaren Doyle`,
    true);
  sent("c016", "tpl-offer", null, 2);

  // Thomas (hired)
  const t1 = sent("c018", "tpl-ref-standard", 0, 30);
  reply(t1, 29, `Thomas was an excellent senior accountant. Accurate, calm under pressure at year end, and very good with auditors. We'd re-employ him.\n\nAlison Grant`, true);
  sent("c018", "tpl-offer", null, 26);

  // Priya replied to the screening invite (unread)
  const p1 = sent("c005", "tpl-screening", null, 2);
  reply(p1, 1, `Hi,\n\nThanks for reaching out! I'm free Thursday 10am–1pm or Friday after 3pm (IST). Looking forward to it.\n\nBest,\nPriya`, false);

  // Acknowledgements for recent applicants
  for (const id of ["c002", "c003", "c004"]) sent(id, "tpl-received", null, id === "c002" ? 1 : 1, { kind: "auto" });
  sent("c019", "tpl-reject", null, 10);

  // Bookings: Emily booked, Chloe hasn't chosen yet
  const slot = (days: number, hour: number) => {
    const d = new Date(now + days * 86400000);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  db.bookings.push({
    id: "bseed1", token: "demo-emily-7f3k", candidateId: "c009", createdAt: iso(now, -3),
    slots: [slot(2, 14), slot(2, 16), slot(3, 15)], durationMins: 45, mode: "Video call",
    location: "https://meet.google.com/abc-defg-hij", interviewers: "Finance Director, Senior Accountant",
    timezoneLabel: "UK time", status: "booked", chosenSlot: slot(2, 14), bookedAt: iso(now, -2),
  });
  db.bookings.push({
    id: "bseed2", token: "demo-chloe-9q2m", candidateId: "c011", createdAt: iso(now, -1),
    slots: [slot(1, 23), slot(2, 0), slot(4, 23)], durationMins: 30, mode: "Video call",
    location: "https://meet.google.com/xyz-abcd-efg", interviewers: "Head of People",
    timezoneLabel: "UK time", status: "pending",
  });

  db.emails.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  db.inbound.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
