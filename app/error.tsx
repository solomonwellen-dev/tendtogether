"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="wrap narrow"><h1>This page didn’t load</h1><p style={{ margin: "12px 0 20px" }}>What your family has saved is safe. Check your connection and try again.</p><button className="btn" onClick={reset}>Try again</button></main>;
}
