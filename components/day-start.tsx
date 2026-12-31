"use client";
import { useEffect, useState } from "react";
/** Days are counted in UTC, so this says when a new one starts for whoever is looking. */
export function DayStart() {
  const [t, setT] = useState("");
  useEffect(() => { const d = new Date(); d.setUTCHours(24, 0, 0, 0); setT(d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })); }, []);
  return t && <>A new day starts at {t} your time.</>;
}
