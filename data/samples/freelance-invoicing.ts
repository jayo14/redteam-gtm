import type { SampleDataset } from "./types";

/**
 * Synthetic dataset — 11 condensed discovery interviews.
 * Every person and company here is invented. No real personal data.
 */
const notes = `Freelancer Damola (brand designer): I send invoices from a Word template and chase people on WhatsApp. Two clients are four weeks late right now.
Freelancer Damola: Chasing is the worst part. I feel like I am begging for money I already earned.
Freelancer Ifeoma (developer): I tried a proper invoicing tool. It was 15 dollars a month and my clients ignored the emails anyway.
Freelancer Ifeoma: I would pay 5 dollars a month if it chased people automatically and sounded professional instead of desperate.
Freelancer Seyi (copywriter): My system is one Excel sheet with a column for date sent and date paid. It works fine because I only have four clients.
Freelancer Seyi: Honestly the money problem is not the invoice, it is that the client never approved the work in writing in the first place.
Agency owner Ngozi: We invoice from QuickBooks and my accountant handles follow-up. For a solo freelancer that is overkill.
Agency owner Ngozi: The real pain at my size is reconciliation across twelve clients, not sending the invoice.
Freelancer Damola: Most of my clients are on WhatsApp, not email. If it does not work inside WhatsApp I will not use it.
Freelancer Ifeoma: I would actually prefer email. WhatsApp feels too informal for an invoice with a deadline.
Freelancer Chidi (video editor): Sounds cool, I would definitely try it. Let me know when it is live.
Freelancer Chidi: I do not think I would pay though. I just put a reminder in my calendar and call them.
Freelancer Seyi: My clients pay late because their own finance team is slow, not because they forgot. A reminder does not fix that.
Accountant Funmi: Freelancers underestimate how much a formal invoice with the right tax details matters. Most templates are non-compliant.
Accountant Funmi: If the tool produced a compliant invoice with the correct VAT line, that is worth more than the reminders.
Freelancer Ifeoma: I lost a client relationship once because I chased too aggressively. Tone matters more than frequency.
Freelancer Damola: What I want is one screen: who owes me, how late, and one button that sends a polite nudge.
Freelancer Chidi: Mobile only for me. I do not open a laptop to invoice anyone.
Freelancer Seyi: I would use it if it was free and took five minutes. I would not pay for something I already do in Excel.
Agency owner Ngozi: If you solved the compliance piece for Nigerian freelancers properly, I would introduce you to my network.`;

export const freelanceInvoicing: SampleDataset = {
  id: "freelance-invoicing",
  title: "Freelance invoice chaser",
  subtitle:
    "11 interviews with solo freelancers. Real pain, but the workaround is nearly free.",
  thesis:
    "We are building an invoice and payment-reminder tool for solo freelancers in Nigeria. It auto-chases late clients over WhatsApp and generates a compliant invoice. We plan to charge 5 dollars per month.",
  notes,
  interviewCount: 11,
  wordCount: notes.trim().split(/\s+/).length,
};
