// Home page FAQ: describes the prototype's implemented behavior, not unconfirmed
// real-world eligibility or insurance policies. Update alongside product changes.

export type Faq = { question: string; answer: string };

export const FAQS: Faq[] = [
  {
    question: "What do I need to rent a car on Carrus?",
    answer:
      "Choose your dates and a car, then check out as a guest or sign in. Before pickup, upload your driver's license and proof of insurance. Some cars book instantly. For Request to book listings, the host has 24 hours to respond; a declined or expired request releases the car and refunds the simulated payment.",
  },
  {
    question: "Do I need my own insurance?",
    answer:
      "Upload proof of insurance before pickup. Carrus checks that a document is on file; this prototype does not verify coverage or issue an insurance policy. The Protection line in the demo price is part of simulated pricing, not evidence of coverage.",
  },
  {
    question: "What driver documents do I need?",
    answer:
      "Upload a valid driver's license and proof of insurance as images or PDFs, and bring your license to pickup. Carrus checks that the required uploads are present. It does not determine whether a particular license is accepted for a real rental.",
  },
  {
    question: "Can other people drive a car that I rented?",
    answer:
      "Additional-driver registration and approval are not available in this prototype. Each reservation records one renter and their documents.",
  },
  {
    question: "What is the cancellation policy on Carrus?",
    answer:
      "For confirmed Carrus partner bookings, cancelling at least 24 hours before pickup gives a full simulated refund. Inside that window, one day's rate is kept, capped at the booking total. Pending requests can be withdrawn without a fee. Open your reservation to see the refund preview before confirming; external offers may follow their provider's terms.",
  },
  {
    question: "What happens if I have an accident?",
    answer:
      "Carrus is a class prototype and cannot dispatch emergency or roadside assistance. For a real emergency, contact local emergency services first. For an issue with an app booking, message your host in Inbox or contact Carrus support. Your reservation contains the pickup and return condition records.",
  },
  {
    question: "Can I get my car delivered to me?",
    answer:
      "Delivery is not available yet. Follow the pickup and return details on your reservation. Search shows how far each car is from the location you entered.",
  },
  {
    question: "How do I get discounts when renting a car?",
    answer:
      "Carrus does not have promo codes yet. Sort by Lowest total, which includes mandatory fees, set a daily price limit or trip budget, and use Compare to line up to three cars side by side.",
  },
  {
    question: "What are the cleaning and safety policies on Carrus?",
    answer:
      "Hosts mark cars ready after confirming they are clean and fueled. At pickup, record the exterior, fuel gauge and interior with photos. A $50 cleaning fee applies when the car is returned Dirty and was not already Dirty at pickup; Light dirt has no cleaning fee. Fuel is $20 per quarter tank below the pickup level. Damage is flagged, not priced automatically. Verified means the partner account was approved, not that the vehicle has a safety certification.",
  },
];
