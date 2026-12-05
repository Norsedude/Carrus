# Final demo and Q&A

Use the [local setup](../../README.md#run-locally). Run with a disposable local database and open separate browser profiles for renter and partner.

1. **Search and compare.** Start with the demo seed. Enter San Jose and open **Pickup**. Pick a date and time, select **Choose return**, and choose a return in the same window. Show how the range updates, then apply and search. Try a fuel filter, compare two vehicles, and open a listing to see its availability calendar.
2. **Book and verify the total.** Review the quote and complete simulated checkout with the approving test card. Show the confirmation and matching entry in Trips. The declining test card exercises the failed payment path.
3. **Manage the booking.** Open Inbox and show the task overview, then open the booking-specific conversation. Edit a suggested reply and send it. Sign in as the owning partner in another browser profile and reply. Show the past-trip filter and resize the desktop panels.
4. **Show the lifecycle.** With the Sanjay fixture, use active booking #1004 for a return inspection. Review the completed trip and any assessed charges as the renter. Open completed booking #1008 to demonstrate the dispute entry point and use the administrator view to show the dispute queue. Seeding replaces demo bookings, so reseed between these two parts.
5. **Close with verification.** Toggle dark/light, explain the local and hosted environments, and open the [test evidence](../FINAL_TEST_REPORT.md).

| Question | Answer |
| --- | --- |
| Why does the quote matter? | It identifies a specific vehicle and itemizes the total before checkout. The server rechecks availability before reserving it. |
| Who can see a booking conversation? | The renter and owning host have scoped access. A guest keeps access in the browser that placed the reservation. Messages on old or closed bookings remain available where the user has access. |
| Can a Fleet booking charge a card or contact a rental company? | Fleet inventory and external checkout are simulated. The optional data services provide model and image information. |
| What happens if a place or route lookup is unavailable? | Known locations can still be searched. Route estimates can fall back to approximate results. |
| How can a reviewer reproduce the results? | Follow the local instructions and run the test commands against the local Supabase stack. The written plan and validation report are linked in the deliverables index. |
