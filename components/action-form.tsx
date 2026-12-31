"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { buzz } from "./native";
import type { State } from "@/lib/form";
type Props = { action: (s: State, f: FormData) => Promise<State>; submit: string; pending: string; children?: React.ReactNode; button?: string; confirm?: string; label?: string };
/** Runs a server action. Keeps what was typed if it fails, clears the form if it reports success. */
export function ActionForm({ action, submit, pending, children, button = "btn full", confirm, label }: Props) {
  const [state, run, busy] = useActionState(action, {}), ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); if (state.ok || state.error) buzz(!state.error); }, [state]);
  return <form ref={ref} action={run} onSubmit={(e) => {
    e.preventDefault();
    if (busy || (confirm && !window.confirm(confirm))) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  }}>
    {children}
    {state.error && <p role="alert" className="err">{state.error}</p>}
    {state.ok && !busy && <p role="status" className="good">{state.ok}</p>}
    <button className={button} disabled={busy} aria-label={label}>{busy ? pending : submit}</button>
  </form>;
}
