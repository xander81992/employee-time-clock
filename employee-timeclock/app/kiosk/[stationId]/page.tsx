"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";

type Result = {
  type: "success" | "error";
  title: string;
  detail: string;
};

export default function KioskPage() {
  const params = useParams<{ stationId: string }>();
  const stationId = useMemo(() => decodeURIComponent(params.stationId || "main"), [params.stationId]);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(new Date());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, [result]);

  async function punch(action: "IN" | "OUT") {
    if (!/^\d{4}$/.test(code)) {
      setResult({ type: "error", title: "Invalid code", detail: "Enter your 4-digit employee code." });
      return;
    }

    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeNumber: code,
          code,
          stationId,
          action
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record time.");

      const hours = data.totalMinutes ? ` Shift total: ${(data.totalMinutes / 60).toFixed(2)} hours.` : "";
      setResult({
        type: "success",
        title: action === "IN" ? `Welcome, ${data.employeeName}` : `Goodbye, ${data.employeeName}`,
        detail: `${action === "IN" ? "Timed in" : "Timed out"} at ${data.time}.${hours}`
      });
      setCode("");
      window.setTimeout(() => setResult(null), 6000);
    } catch (error) {
      setResult({
        type: "error",
        title: "Not recorded",
        detail: error instanceof Error ? error.message : "Please try again."
      });
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
  }

  return (
    <main className="kiosk-page">
      <section className="kiosk-shell">
        <header className="kiosk-header">
          <div>
            <p className="eyebrow">EMPLOYEE TIME CLOCK</p>
            <h1>Time In / Time Out</h1>
          </div>
          <div className="clock-block">
            <strong>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}</strong>
            <span>{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
          </div>
        </header>

        <div className="station-pill">Station: {stationId}</div>

        <form onSubmit={submit} className="kiosk-form">
          <label htmlFor="employee-code">Enter your 4-digit employee code</label>
          <input
            ref={inputRef}
            id="employee-code"
            className="code-input"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="••••"
            aria-label="4-digit employee code"
          />

          <div className="punch-buttons">
            <button disabled={busy} type="button" className="punch-button time-in" onClick={() => punch("IN")}>
              <span>↓</span>
              Time In
            </button>
            <button disabled={busy} type="button" className="punch-button time-out" onClick={() => punch("OUT")}>
              <span>↑</span>
              Time Out
            </button>
          </div>
        </form>

        {busy && <div className="notice neutral">Recording your time…</div>}
        {result && (
          <div className={`notice ${result.type}`} role="status">
            <strong>{result.title}</strong>
            <span>{result.detail}</span>
          </div>
        )}

        <p className="kiosk-help">For corrections, contact your supervisor.</p>
      </section>
    </main>
  );
}
