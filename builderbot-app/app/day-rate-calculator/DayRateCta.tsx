"use client";

import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

/** The last line of the calculator page: sign up, or for a signed-in trade, get on with a quote. */
export default function DayRateCta() {
  const { user, loading } = useAuth();
  if (!loading && user) {
    return (
      <p className="mt-4">
        <Link href="/quotes" className="font-bold text-clay-700 underline">
          Start a quote
        </Link>
        . Change your saved rates here or in{" "}
        <Link href="/settings" className="font-bold text-clay-700 underline">
          Settings
        </Link>
        .
      </p>
    );
  }
  return (
    <p className="mt-4">
      <Link href="/try" className="font-bold text-clay-700 underline">
        Try free, sign up to send
      </Link>
      . Nothing is sent until you have an account.
    </p>
  );
}
