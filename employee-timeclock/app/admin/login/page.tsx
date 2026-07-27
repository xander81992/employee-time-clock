"use client";

import { FormEvent, useState } from "react";
import { FirebaseError } from "firebase/app";
import {
  signInWithEmailAndPassword,
  signOut
} from "firebase/auth";
import { useRouter } from "next/navigation";
import { firebaseAuth } from "@/lib/firebase-client";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setBusy(true);
    setError("");

    try {
      // First, verify the email and password with Firebase Authentication.
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim().toLowerCase(),
        password
      );

      // Get a fresh Firebase ID token.
      const token = await credential.user.getIdToken(true);

      // Verify that the signed-in user is listed in the admins collection.
      const response = await fetch("/api/admin/summary", {
        method: "GET",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        await signOut(firebaseAuth);

        if (response.status === 403) {
          throw new Error(
            "LOGIN_WORKED_BUT_NOT_ADMIN"
          );
        }

        if (response.status === 401) {
          throw new Error(
            "LOGIN_WORKED_BUT_TOKEN_REJECTED"
          );
        }

        if (response.status === 500) {
          throw new Error(
            data.error || "FIREBASE_ADMIN_SERVER_ERROR"
          );
        }

        throw new Error(
          data.error || `ADMIN_CHECK_FAILED_${response.status}`
        );
      }

      router.replace("/admin");
      router.refresh();
    } catch (err) {
      console.error("Login error:", err);

      if (err instanceof FirebaseError) {
        switch (err.code) {
          case "auth/invalid-credential":
          case "auth/wrong-password":
          case "auth/user-not-found":
            setError(
              `Firebase error: ${err.code}. The email or password was not accepted.`
            );
            break;

          case "auth/invalid-api-key":
            setError(
              "Firebase error: auth/invalid-api-key. Check NEXT_PUBLIC_FIREBASE_API_KEY in Vercel."
            );
            break;

          case "auth/unauthorized-domain":
            setError(
              "Firebase error: auth/unauthorized-domain. Add this Vercel domain to Firebase Authorized domains."
            );
            break;

          case "auth/operation-not-allowed":
            setError(
              "Firebase error: auth/operation-not-allowed. Enable Email/Password in Firebase Authentication."
            );
            break;

          case "auth/network-request-failed":
            setError(
              "Firebase error: auth/network-request-failed. The browser could not connect to Firebase."
            );
            break;

          case "auth/too-many-requests":
            setError(
              "Firebase error: auth/too-many-requests. Wait several minutes before trying again."
            );
            break;

          default:
            setError(
              `Firebase error: ${err.code}. ${err.message}`
            );
        }
      } else if (err instanceof Error) {
        if (err.message === "LOGIN_WORKED_BUT_NOT_ADMIN") {
          setError(
            "Your email and password worked, but your Firebase UID is not configured correctly in the admins collection."
          );
        } else if (
          err.message === "LOGIN_WORKED_BUT_TOKEN_REJECTED"
        ) {
          setError(
            "Your login worked, but the server rejected the authentication token."
          );
        } else if (
          err.message === "Unable to load dashboard summary." ||
          err.message === "FIREBASE_ADMIN_SERVER_ERROR"
        ) {
          setError(
            "Your login worked, but the Firebase Admin service-account settings in Vercel are incorrect."
          );
        } else {
          setError(`Login error: ${err.message}`);
        }
      } else {
        setError("An unknown login error occurred.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark">TC</div>

        <p className="eyebrow">ADMIN ACCESS</p>

        <h1>Attendance Dashboard</h1>

        <label>
          Email address
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {error && (
          <div className="form-error">
            {error}
          </div>
        )}

        <button
          className="button primary full"
          disabled={busy}
          type="submit"
        >
          {busy ? "Checking account…" : "Sign In"}
        </button>
      </form>
    </main>
  );
}
