// Calendar helpers for interview bookings: an .ics invite (works in Gmail,
// Outlook and Apple Calendar) and a one-click "Add to Google Calendar" link.

function stamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export type CalEvent = {
  uid: string;
  start: string; // ISO
  durationMins: number;
  title: string;
  description: string;
  location: string;
  organizerEmail?: string;
  attendeeEmail?: string;
  attendeeName?: string;
};

export function buildIcs(e: CalEvent) {
  const start = new Date(e.start);
  const end = new Date(start.getTime() + e.durationMins * 60000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hiring Pipeline//EN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    `DESCRIPTION:${esc(e.description)}`,
    `LOCATION:${esc(e.location)}`,
    e.organizerEmail ? `ORGANIZER:mailto:${e.organizerEmail}` : "",
    e.attendeeEmail ? `ATTENDEE;CN=${esc(e.attendeeName ?? e.attendeeEmail)};RSVP=TRUE:mailto:${e.attendeeEmail}` : "",
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return lines.join("\r\n");
}

export function googleCalendarLink(e: Pick<CalEvent, "start" | "durationMins" | "title" | "description" | "location">) {
  const start = new Date(e.start);
  const end = new Date(start.getTime() + e.durationMins * 60000);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${stamp(start)}/${stamp(end)}`,
    details: e.description,
    location: e.location,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
