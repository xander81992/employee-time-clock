import { NextRequest, NextResponse } from "next/server";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import { dateKey, dateTimeLabel } from "@/lib/time";
import type { PunchAction } from "@/lib/types";

export const runtime = "nodejs";

function hashCode(code: string, salt: string) {
  return scryptSync(code, salt, 64).toString("hex");
}

function verifyCode(code: string, salt: string, storedHash: string) {
  const supplied = Buffer.from(hashCode(code, salt), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return supplied.length === stored.length && timingSafeEqual(supplied, stored);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const employeeNumber = String(body.employeeNumber || "").trim();
    const code = String(body.code || "").trim();
    const stationId = String(body.stationId || "main").trim().slice(0, 50);
    const action = String(body.action || "").toUpperCase() as PunchAction;

    if (!/^\d{4}$/.test(employeeNumber) || !/^\d{4}$/.test(code)) {
      return NextResponse.json({ error: "Enter a valid 4-digit employee code." }, { status: 400 });
    }
    if (!(["IN", "OUT"] as string[]).includes(action)) {
      return NextResponse.json({ error: "Choose Time In or Time Out." }, { status: 400 });
    }

    const db = getAdminDb();
    const employeeQuery = await db
      .collection("employees")
      .where("employeeNumber", "==", employeeNumber)
      .limit(1)
      .get();

    if (employeeQuery.empty) {
      return NextResponse.json({ error: "Employee code not found." }, { status: 404 });
    }

    const employeeDoc = employeeQuery.docs[0];
    const employee = employeeDoc.data();

    if (!employee.active) {
      return NextResponse.json({ error: "This employee is inactive." }, { status: 403 });
    }
    if (!employee.codeSalt || !employee.codeHash || !verifyCode(code, employee.codeSalt, employee.codeHash)) {
      return NextResponse.json({ error: "Incorrect employee code." }, { status: 401 });
    }

    const now = Timestamp.now();
    let totalMinutes = 0;

    await db.runTransaction(async (transaction) => {
      const freshEmployee = await transaction.get(employeeDoc.ref);
      const data = freshEmployee.data();
      if (!data) throw new Error("EMPLOYEE_NOT_FOUND");

      if (action === "IN") {
        if (data.activeShiftId) throw new Error("ALREADY_CLOCKED_IN");

        const shiftRef = db.collection("shifts").doc();
        transaction.create(shiftRef, {
          employeeId: employeeDoc.id,
          employeeName: data.name,
          employeeNumber: data.employeeNumber,
          stationId,
          status: "OPEN",
          dateKey: dateKey(now.toDate()),
          timeIn: now,
          timeOut: null,
          totalMinutes: 0,
          createdAt: now,
          updatedAt: now
        });
        transaction.update(employeeDoc.ref, {
          activeShiftId: shiftRef.id,
          activeSince: now,
          updatedAt: now
        });
      } else {
        if (!data.activeShiftId) throw new Error("NOT_CLOCKED_IN");

        const shiftRef = db.collection("shifts").doc(data.activeShiftId);
        const shiftDoc = await transaction.get(shiftRef);
        if (!shiftDoc.exists) throw new Error("SHIFT_NOT_FOUND");

        const shift = shiftDoc.data();
        const timeIn = shift?.timeIn as Timestamp | undefined;
        if (!timeIn) throw new Error("SHIFT_NOT_FOUND");

        totalMinutes = Math.max(0, Math.round((now.toMillis() - timeIn.toMillis()) / 60000));
        transaction.update(shiftRef, {
          status: "CLOSED",
          timeOut: now,
          totalMinutes,
          updatedAt: now
        });
        transaction.update(employeeDoc.ref, {
          activeShiftId: null,
          activeSince: null,
          updatedAt: now
        });
      }
    });

    return NextResponse.json({
      ok: true,
      employeeName: employee.name,
      action,
      time: dateTimeLabel(now.toDate()),
      totalMinutes
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    const known: Record<string, [string, number]> = {
      ALREADY_CLOCKED_IN: ["You are already clocked in.", 409],
      NOT_CLOCKED_IN: ["You are not currently clocked in.", 409],
      EMPLOYEE_NOT_FOUND: ["Employee not found.", 404],
      SHIFT_NOT_FOUND: ["Open shift could not be found. Contact a supervisor.", 409]
    };
    const [friendly, status] = known[message] || ["Unable to record the punch. Please try again.", 500];
    return NextResponse.json({ error: friendly }, { status });
  }
}
