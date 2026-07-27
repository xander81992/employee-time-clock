import Link from "next/link";

export default function HomePage() {
  return (
    <main className="landing-page">
      <section className="hero-card">
        <div className="brand-mark">TC</div>
        <p className="eyebrow">EMPLOYEE ATTENDANCE</p>
        <h1>Simple QR Time Clock</h1>
        <p className="hero-copy">
          Employees scan one stationary QR code, enter their 4-digit employee code,
          and select Time In or Time Out.
        </p>
        <div className="hero-actions">
          <Link className="button primary" href="/kiosk/main">Open Time Clock</Link>
          <Link className="button secondary" href="/admin/login">Admin Dashboard</Link>
        </div>
      </section>
    </main>
  );
}
