import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase-admin";
import { dateKey, dateRangeToUtc } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSafeErrorMessage(error: unknown): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : String(error || "Unknown server error");

  return rawMessage
    .replace(
      /-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/g,
      "[PRIVATE KEY HIDDEN]"
    )
    .replace(
      /AIza[0-9A-Za-z_-]{20,}/g,
      "[API KEY HIDDEN]"
    )
    .slice(0, 500);
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const db = getAdminDb();
    const today = dateKey(new Date());
    const { start, end } = dateRangeToUtc(today, today);

    const [employeesSnapshot, shiftsSnapshot] = await Promise.all([
      db.collection("employees").get(),

      db.collection("shifts")
        .where("timeIn", ">=", Timestamp.fromDate(start))
        .where("timeIn", "<=", Timestamp.fromDate(end))
        .orderBy("timeIn", "desc")
        .get()
    ]);

    const now = Date.now();
    let totalMinutesToday = 0;
    let openShifts = 0;

    for (const doc of shiftsSnapshot.docs) {
      const data = doc.data();

      if (data.status === "OPEN") {
        openShifts += 1;

        totalMinutesToday += Math.max(
          0,
          Math.round(
            (now - data.timeIn.toDate().getTime()) / 60000
          )
        );
      } else {
        totalMinutesToday += Number(data.totalMinutes || 0);
      }
    }

    return NextResponse.json({
      activeEmployees: employeesSnapshot.docs.filter(
        (doc) => doc.data().active
      ).length,

      currentlyClockedIn: employeesSnapshot.docs.filter(
        (doc) => Boolean(doc.data().activeShiftId)
      ).length,

      shiftsToday: shiftsSnapshot.size,
      openShifts,
      totalMinutesToday
    });
  } catch (error) {
    console.error("ADMIN SUMMARY ERROR:", error);

    const message = getSafeErrorMessage(error);

    if (message === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    if (message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Admin access is required." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        error: `ADMIN SERVER ERROR: ${message}`
      },
      { status: 500 }
    );
  }
}
