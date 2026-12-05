"use client";

import { CalendarDays, CarFront, MapPin } from "lucide-react";
import { StateBadge } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { BookingContext } from "@/server/messages/context";

export function BookingSummary({ booking }: { booking: BookingContext["booking"] }) {
  return <li className="mb-5 rounded-xl border border-gray-200 bg-gray-50 p-4" data-testid="booking-summary">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900"><CarFront className="size-4" aria-hidden />{booking.vehicle}</h3>
      <StateBadge state={booking.state} />
    </div>
    <p className="mt-1 text-xs text-gray-500">Booking {booking.reference}</p>
    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
      <div><dt className="flex items-center gap-1 text-gray-500"><CalendarDays className="size-3" aria-hidden />Pickup</dt><dd className="mt-1 text-gray-900">{formatDateTime(booking.pickupAt, booking.timeZone)}</dd></div>
      <div><dt className="text-gray-500">Return</dt><dd className="mt-1 text-gray-900">{formatDateTime(booking.returnAt, booking.timeZone)}</dd></div>
    </dl>
    <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-600"><MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />{booking.location}</p>
  </li>;
}

export function OpeningMessages({ openings, viewer, open, onUse }: {
  openings: BookingContext["openings"]; viewer: "customer" | "partner"; open: boolean; onUse: (body: string) => void;
}) {
  return openings.map((opening) => <li key={opening.role} className={`mb-3 flex ${opening.role === viewer ? "justify-end" : "justify-start"}`} data-testid="opening-message" data-role={opening.role}>
    <div className="max-w-[90%] rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3.5 py-3 text-sm text-gray-600">
      <p className="mb-1 text-[11px] font-medium text-gray-500">{opening.role === "customer" ? "Renter" : "Host"} · Suggested opening</p>
      <p>{opening.body}</p>
      {open && opening.role === viewer && <button type="button" className="mt-2 text-xs font-semibold text-gray-900 underline underline-offset-4" onClick={() => onUse(opening.body)}>Use this reply</button>}
    </div>
  </li>);
}
