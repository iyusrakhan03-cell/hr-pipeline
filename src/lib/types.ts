export const STAGES = [
  "applied",
  "screening",
  "interview",
  "reference_check",
  "offer",
  "hired",
  "rejected",
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  reference_check: "Reference Check",
  offer: "Offer",
  hired: "Hired",
  rejected: "Rejected",
};

export type Job = {
  slug: string;
  title: string;
  department: string;
  location: string;
  open: boolean;
};

export type PreviousEmployer = {
  id: string;
  company: string;
  jobTitle: string;
  startDate: string; // YYYY-MM
  endDate: string; // YYYY-MM or "present"
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  contactPhone: string;
};

export type CvExperience = {
  company: string;
  title: string;
  period: string;
  bullets: string[];
};

export type Cv = {
  summary: string;
  experience: CvExperience[];
  education: string[];
  skills: string[];
};

export type Preferences = {
  expectedSalary: string;
  currency: string;
  workMode: "On-site" | "Hybrid" | "Remote" | "Any";
  employmentType: "Full-time" | "Part-time" | "Contract";
  preferredLocation: string;
  noticePeriod: string;
  willingToRelocate: boolean;
};

export type Note = { id: string; at: string; text: string };

export type Candidate = {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  email: string;
  phone: string;
  country: string; // ISO-2 code
  region: string; // state / province (free text, used for US salary-history rules)
  city: string;
  linkedin: string;
  jobSlug: string;
  source: string;
  stage: Stage;
  seen: boolean;
  currentTitle: string;
  yearsExperience: number;
  preferences: Preferences;
  previousEmployers: PreviousEmployer[];
  referenceConsent: boolean;
  cv: Cv;
  cvFile?: { fileName: string; storedAs: string; size: number };
  cvText?: string;
  aiSummary?: { text: string; generatedAt: string; source: "ai" | "basic" };
  stageHistory: { stage: Stage; at: string }[];
  notes: Note[];
};

export type FollowUp = {
  dueAt: string;
  status: "scheduled" | "sent" | "cancelled";
  reason?: string;
  sentLogId?: string;
};

export type TemplateAudience = "candidate" | "reference";

export type EmailTemplate = {
  id: string;
  name: string;
  audience: TemplateAudience;
  subject: string;
  body: string;
  builtIn: boolean;
};

export type EmailStatus = "sent" | "simulated" | "failed";

export type EmailLog = {
  id: string;
  candidateId: string;
  audience: TemplateAudience;
  toName: string;
  toEmail: string;
  company?: string;
  subject: string;
  body: string;
  templateName: string;
  status: EmailStatus;
  error?: string;
  sentAt: string;
  employerId?: string;
  messageId?: string;
  kind?: "manual" | "bulk" | "auto" | "followup" | "booking";
  followUp?: FollowUp;
  repliedAt?: string;
};

export type InboundEmail = {
  id: string;
  candidateId: string;
  replyToLogId?: string;
  audience: TemplateAudience;
  company?: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  messageId: string;
  read: boolean;
  simulated?: boolean;
};

export type Booking = {
  id: string;
  token: string;
  candidateId: string;
  createdAt: string;
  slots: string[]; // ISO times
  durationMins: number;
  mode: "Video call" | "Phone" | "In person";
  location: string; // meeting link or address
  interviewers: string;
  timezoneLabel: string;
  status: "pending" | "booked" | "cancelled";
  chosenSlot?: string;
  bookedAt?: string;
};

export type StageRuleMode = "off" | "ask" | "auto";
export type StageRule = { templateId: string; mode: StageRuleMode };

export type Settings = {
  followUpEnabled: boolean;
  followUpDays: number;
  autoAcknowledge: boolean; // "Application received" email on new application
  stageRules: Partial<Record<Stage, StageRule>>;
  lastInboxCheck?: string;
  lastInboxError?: string;
};

export type Db = {
  version: number;
  jobs: Job[];
  candidates: Candidate[];
  templates: EmailTemplate[];
  emails: EmailLog[];
  inbound: InboundEmail[];
  bookings: Booking[];
  settings: Settings;
};
