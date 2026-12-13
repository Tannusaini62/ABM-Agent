/**
 * ABM Analytics metric types.
 * Sections: Campaign Performance, Accounts Researched, Contacts Identified,
 * Emails Generated, Emails Sent, Replies, Follow-ups, Conversion Metrics.
 */

export interface ABMAnalyticsSummary {
  accountsResearched: number;
  contactsIdentified: number;
  emailsGenerated: number;
  emailsSent: number;
  replies: number;
  followups: number;
  meetingsBooked: number;
  conversionRate: number;
}
