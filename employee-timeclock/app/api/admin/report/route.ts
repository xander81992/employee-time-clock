import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase-admin";
import { dateRangeToUtc } from "@/lib/time";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const from = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");
    if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return NextResponse.json({ error: "A valid from and to date are required." }, { status: 400 });
    }

    const { start, end } = dateRangeToUtc(from, to);
    const snapshot = await getAdminDb()
      .collection("shifts")
      .where("timeIn", ">=", Timestamp.fromDate(start))
      .where("timeIn", "<=", Timestamp.fromDate(end))
      .orderBy("timeIn", "desc")
      .get();

    const now = Date.now();
    const shifts = snapshot.docs.map((doc) => {
      const data = doc.data();
      const timeIn = data.timeIn?.toDate?.() as Date;
      const timeOut = data.timeOut?.toDate?.() as Date | undefined;
      const totalMinutes = data.status === "OPEN"
        ? Math.max(0, Math.round((now - timeIn.getTime()) / 60000))
        : Number(data.totalMinutes || 0);
      return {
        id: doc.id,
        employeeId: data.employeeId,
        employeeName: data.employeeName,
        employeeNumber: data.employeeNumber,
        stationId: data.stationId,
        status: data.status,
        dateKey: data.dateKey,
        timeIn: timeIn.toISOString(),
        timeOut: timeOut ? timeOut.toISOString() : null,
        totalMinutes
      };
    });

    return NextResponse.json({ shifts });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "UNAUTHORIZED") return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (message === "FORBIDDEN") return NextResponse.json({ error: "Admin access is required." }, { status: 403 });
    return NextResponse.json({ error: "Unable to load the report." }, { status: 500 });
  }
}
