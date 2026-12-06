// Customer-support contact details and topics. Safe to import from client code.
// Carrus is a course prototype, so the phone number and hours are intentionally
// fictional: 555-01xx numbers are reserved for fiction and never ring anyone.

export const SUPPORT = {
  phoneDisplay: "(408) 555-0142",
  phoneTel: "+14085550142",
  hours: [
    { days: "Mon–Fri", time: "8 AM – 8 PM PT" },
    { days: "Sat–Sun", time: "9 AM – 5 PM PT" },
  ],
  replyTime: "within 1 business day",
} as const;

export const SUPPORT_TOPICS = [
  { value: "booking", label: "A booking" },
  { value: "payment", label: "Payment" },
  { value: "listing", label: "A listing" },
  { value: "account", label: "My account" },
  { value: "other", label: "Something else" },
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number]["value"];
export const SUPPORT_TOPIC_VALUES = SUPPORT_TOPICS.map((t) => t.value) as [SupportTopic, ...SupportTopic[]];
