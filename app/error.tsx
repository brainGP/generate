"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="empty" style={{ paddingTop: 120 }}><h1 className="large">This page did not load</h1><p className="read">Your drawings are safe in this browser. Try loading the page again.</p><button className="solid" onClick={reset}>Try again</button></main>;
}
