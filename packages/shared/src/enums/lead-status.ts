/** Inbox state of a lead: new -> contacted -> archived, and archived -> new to reopen. */
const LeadStatus = {
  NEW: "new",
  CONTACTED: "contacted",
  ARCHIVED: "archived",
} as const;

type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];

export { LeadStatus };
