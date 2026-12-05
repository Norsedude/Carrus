// Home page "Frequently asked questions". Plain data so it is easy to edit.
//
// These answers describe what Carrus does today. Before launch, the team should
// confirm the ones marked CONFIRM (they are policy decisions, not just facts)
// and update them as features ship (cancellation flow, delivery, discounts).

export type Faq = { question: string; answer: string };

export const FAQS: Faq[] = [
  {
    question: "What do I need to rent a car on Carrus?",
    answer:
      "A free Carrus account, your pickup and return dates, and a way to pay at checkout. Search for a car, compare the totals, then reserve. Some cars book instantly. Others are “Request to book”: the owner has 24 hours to approve, and if they decline or don’t answer, the car is released and you’re refunded.",
  },
  {
    // CONFIRM: the insurance terms behind the Protection line.
    question: "Do I need my own insurance?",
    answer:
      "Every price breakdown lists a Protection line and all mandatory fees, so you can see the full cost before you book. Damage isn’t priced automatically: any claim is reviewed against the photos taken at pickup and return. If you have personal auto insurance, ask your insurer whether it covers rental cars.",
  },
  {
    // CONFIRM: license and age rules.
    question: "Do I need a US license to drive in the US?",
    answer:
      "The driver needs a valid driver’s license and should bring it to pickup. Visitors from other countries should check that their license is accepted in the state where they’ll drive. An International Driving Permit can help if your license isn’t in English.",
  },
  {
    // CONFIRM: additional drivers.
    question: "Can other people drive a car that I rented?",
    answer: "Not yet. A reservation covers one driver, the person who booked it. Adding extra drivers isn’t available at the moment.",
  },
  {
    question: "What is the cancellation policy on Carrus?",
    answer:
      "Cars listed on Carrus offer free cancellation up to 24 hours before pickup. Each car’s page shows its policy before you book. Cars from outside sources follow that source’s terms, which are shown on the offer.",
  },
  {
    question: "What happens if I have an accident?",
    answer:
      "Make sure everyone is safe and call 911 if anyone is hurt. Then take photos of the scene and the car, tell the owner, and contact Carrus support as soon as you can. Any damage claim is reviewed against the condition photos from pickup and return.",
  },
  {
    question: "Can I get my car delivered to me?",
    answer:
      "Delivery isn’t available yet. Each car is picked up and returned at the location on its page, and search shows how far every car is from the place you entered.",
  },
  {
    question: "How do I get discounts when renting a car?",
    answer:
      "Carrus doesn’t have promo codes yet. To spend less, sort search results by Lowest total, which includes every mandatory fee, set a maximum price per day, and use Compare to line up to three cars side by side.",
  },
  {
    question: "What are the cleaning and safety policies on Carrus?",
    answer:
      "Before each trip the owner confirms the car is clean and the fuel tank is full. At pickup you complete a condition check with photos of the exterior, fuel gauge and interior. You’re charged a $50 cleaning fee only if the car comes back dirty (light dirt is fine), and $20 for each quarter tank of fuel below the level at pickup. Owners show a Verified badge once Carrus has checked them.",
  },
];
