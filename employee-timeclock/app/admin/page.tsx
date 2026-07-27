"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import * as XLSX from "xlsx";
import { firebaseAuth } from "@/lib/firebase-client";
import type { Employee, Shift } from "@/lib/types";

type Summary = {
  activeEmployees: number;
  currentlyClockedIn: number;
  shiftsToday: number;
  openShifts: number;
  totalMinutesToday: number;
};

function localDate(date: Date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function firstDayOfMonth() {
  const now = new Date();
  return localDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(localDate(new Date()));
  const [name, setName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [stationId, setStationId] = useState("main");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(firebaseAuth, (currentUser) => {
    setUser(currentUser);
    setAuthReady(true);
    if (!currentUser) router.replace("/admin/login");
  }), [router]);

  const apiFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const current = firebaseAuth.currentUser;
    if (!current) throw new Error("Please sign in again.");
    const token = await current.getIdToken();
    const response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
        Authorization: `Bearer ${token}`
      }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
  }, []);

  const loadEmployees = useCallback(async () => {
    const data = await apiFetch("/api/admin/employees");
    setEmployees(data.employees);
  }, [apiFetch]);

  const loadSummary = useCallback(async () => {
    const data = await apiFetch("/api/admin/summary");
    setSummary(data);
  }, [apiFetch]);

  const loadReport = useCallback(async () => {
    const data = await apiFetch(`/api/admin/report?from=${from}&to=${to}`);
    setShifts(data.shifts);
  }, [apiFetch, from, to]);

  useEffect(() => {
    if (!user) return;
    setError("");
    Promise.all([loadEmployees(), loadSummary(), loadReport()]).catch((err) => {
      setError(err instanceof Error ? err.message : "Unable to load dashboard.");
    });
  }, [user, loadEmployees, loadSummary, loadReport]);

  async function addEmployee(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/api/admin/employees", {
        method: "POST",
        body: JSON.stringify({ name, employeeNumber })
      });
      setName("");
      setEmployeeNumber("");
      setMessage("Employee added successfully.");
      await Promise.all([loadEmployees(), loadSummary()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add employee.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleEmployee(employee: Employee) {
    setError("");
    try {
      await apiFetch("/api/admin/employees", {
        method: "PATCH",
        body: JSON.stringify({ id: employee.id, active: !employee.active })
      });
      await Promise.all([loadEmployees(), loadSummary()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update employee.");
    }
  }

  const employeeTotals = useMemo(() => {
    const totals = new Map<string, { name: string; code: string; minutes: number; shifts: number }>();
    for (const shift of shifts) {
      const current = totals.get(shift.employeeId) || {
        name: shift.employeeName,
        code: shift.employeeNumber,
        minutes: 0,
        shifts: 0
      };
      current.minutes += shift.totalMinutes;
      current.shifts += 1;
      totals.set(shift.employeeId, current);
    }
    return [...totals.values()].sort((a, b) => b.minutes - a.minutes);
  }, [shifts]);

  function exportExcel() {
    const detailRows = shifts.map((shift) => ({
      Date: shift.dateKey,
      "Employee Name": shift.employeeName,
      "Employee Code": shift.employeeNumber,
      "Time In": formatDateTime(shift.timeIn),
      "Time Out": formatDateTime(shift.timeOut),
      Status: shift.status,
      "Total Minutes": shift.totalMinutes,
      "Total Hours": Number((shift.totalMinutes / 60).toFixed(2)),
      Station: shift.stationId
    }));
    const summaryRows = employeeTotals.map((row) => ({
      "Employee Name": row.name,
      "Employee Code": row.code,
      Shifts: row.shifts,
      "Total Minutes": row.minutes,
      "Total Hours": Number((row.minutes / 60).toFixed(2))
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(detailRows), "Shift Detail");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), "Employee Summary");
    XLSX.writeFile(workbook, `employee-hours_${from}_to_${to}.xlsx`);
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : ""))
    .replace(/\/$/, "");
  const kioskUrl = `${appUrl}/kiosk/${encodeURIComponent(stationId || "main")}`;

  if (!authReady || !user) {
    return <main className="dashboard-loading">Loading dashboard…</main>;
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <p className="eyebrow">EMPLOYEE ATTENDANCE</p>
          <h1>Time Clock Dashboard</h1>
          <span className="subtle">Signed in as {user.email}</span>
        </div>
        <div className="header-actions">
          <button className="button secondary" onClick={() => Promise.all([loadSummary(), loadEmployees(), loadReport()])}>Refresh</button>
          <button className="button ghost" onClick={() => signOut(firebaseAuth)}>Sign Out</button>
        </div>
      </header>

      {error && <div className="banner error">{error}</div>}
      {message && <div className="banner success">{message}</div>}

      <section className="kpi-grid">
        <article className="kpi-card"><span>Active Employees</span><strong>{summary?.activeEmployees ?? "—"}</strong></article>
        <article className="kpi-card"><span>Currently Clocked In</span><strong>{summary?.currentlyClockedIn ?? "—"}</strong></article>
        <article className="kpi-card"><span>Shifts Today</span><strong>{summary?.shiftsToday ?? "—"}</strong></article>
        <article className="kpi-card"><span>Hours Today</span><strong>{summary ? (summary.totalMinutesToday / 60).toFixed(2) : "—"}</strong></article>
      </section>

      <section className="dashboard-grid">
        <article className="panel employee-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">SETUP</p><h2>Employees</h2></div>
          </div>
          <form className="employee-form" onSubmit={addEmployee}>
            <input required placeholder="Employee name" value={name} onChange={(e) => setName(e.target.value)} />
            <input
              required
              inputMode="numeric"
              maxLength={4}
              placeholder="4-digit code"
              value={employeeNumber}
              onChange={(e) => setEmployeeNumber(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <button disabled={busy} className="button primary" type="submit">Add Employee</button>
          </form>
          <div className="table-wrap compact-table">
            <table>
              <thead><tr><th>Name</th><th>Code</th><th>Status</th><th>Clock</th><th></th></tr></thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id}>
                    <td><strong>{employee.name}</strong></td>
                    <td>{employee.employeeNumber}</td>
                    <td><span className={`status ${employee.active ? "active" : "inactive"}`}>{employee.active ? "Active" : "Inactive"}</span></td>
                    <td>{employee.activeShiftId ? <span className="status clocked">Clocked In</span> : "Out"}</td>
                    <td><button className="text-button" onClick={() => toggleEmployee(employee)}>{employee.active ? "Deactivate" : "Activate"}</button></td>
                  </tr>
                ))}
                {!employees.length && <tr><td colSpan={5} className="empty-cell">No employees added yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel qr-panel">
          <div className="panel-heading"><div><p className="eyebrow">PRINTABLE</p><h2>Stationary QR Code</h2></div></div>
          <label className="field-label">
            Station name
            <input value={stationId} onChange={(e) => setStationId(e.target.value.replace(/[^a-zA-Z0-9-_ ]/g, "").slice(0, 30))} />
          </label>
          <div className="qr-frame"><QRCodeSVG value={kioskUrl} size={210} level="H" includeMargin /></div>
          <p className="qr-url">{kioskUrl}</p>
          <button className="button secondary full" onClick={() => window.print()}>Print QR Code</button>
        </article>
      </section>

      <section className="panel report-panel">
        <div className="panel-heading report-heading">
          <div><p className="eyebrow">REPORTING</p><h2>Employee Hours</h2></div>
          <div className="report-controls">
            <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            <button className="button secondary" onClick={() => loadReport().catch((err) => setError(err.message))}>Apply</button>
            <button className="button primary" disabled={!shifts.length} onClick={exportExcel}>Export Excel</button>
          </div>
        </div>

        <div className="summary-strip">
          <span><strong>{shifts.length}</strong> shifts</span>
          <span><strong>{employeeTotals.length}</strong> employees</span>
          <span><strong>{(shifts.reduce((sum, row) => sum + row.totalMinutes, 0) / 60).toFixed(2)}</strong> total hours</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Employee</th><th>Code</th><th>Time In</th><th>Time Out</th><th>Status</th><th>Hours</th><th>Station</th></tr>
            </thead>
            <tbody>
              {shifts.map((shift) => (
                <tr key={shift.id}>
                  <td>{shift.dateKey}</td>
                  <td><strong>{shift.employeeName}</strong></td>
                  <td>{shift.employeeNumber}</td>
                  <td>{formatDateTime(shift.timeIn)}</td>
                  <td>{formatDateTime(shift.timeOut)}</td>
                  <td><span className={`status ${shift.status === "OPEN" ? "clocked" : "closed"}`}>{shift.status}</span></td>
                  <td>{(shift.totalMinutes / 60).toFixed(2)}</td>
                  <td>{shift.stationId}</td>
                </tr>
              ))}
              {!shifts.length && <tr><td colSpan={8} className="empty-cell">No shifts found for this date range.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
