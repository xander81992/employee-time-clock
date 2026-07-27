import { NextRequest, NextResponse } from "next/server";
import { randomBytes, scryptSync } from "crypto";
import { Timestamp } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

function codeCredentials(code: string) {
  const codeSalt = randomBytes(16).toString("hex");
  const codeHash = scryptSync(code, codeSalt, 64).toString("hex");
  return { codeSalt, codeHash };
}

function authError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "UNAUTHORIZED") return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (message === "FORBIDDEN") return NextResponse.json({ error: "Admin access is required." }, { status: 403 });
  return null;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const snapshot = await getAdminDb().collection("employees").orderBy("name").get();
    const employees = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: data.name,
        employeeNumber: data.employeeNumber,
        active: Boolean(data.active),
        activeShiftId: data.activeShiftId || null,
        activeSince: data.activeSince?.toDate?.().toISOString() || null
      };
    });
    return NextResponse.json({ employees });
  } catch (error) {
    return authError(error) || NextResponse.json({ error: "Unable to load employees." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const name = String(body.name || "").trim();
    const employeeNumber = String(body.employeeNumber || "").trim();

    if (name.length < 2) {
      return NextResponse.json({ error: "Enter the employee name." }, { status: 400 });
    }
    if (!/^\d{4}$/.test(employeeNumber)) {
      return NextResponse.json({ error: "Employee code must be exactly 4 digits." }, { status: 400 });
    }

    const db = getAdminDb();
    const duplicate = await db
      .collection("employees")
      .where("employeeNumber", "==", employeeNumber)
      .limit(1)
      .get();
    if (!duplicate.empty) {
      return NextResponse.json({ error: "That 4-digit employee code is already assigned." }, { status: 409 });
    }

    const now = Timestamp.now();
    const credentials = codeCredentials(employeeNumber);
    const ref = await db.collection("employees").add({
      name,
      employeeNumber,
      ...credentials,
      active: true,
      activeShiftId: null,
      activeSince: null,
      createdAt: now,
      updatedAt: now
    });

    return NextResponse.json({ id: ref.id, name, employeeNumber, active: true }, { status: 201 });
  } catch (error) {
    return authError(error) || NextResponse.json({ error: "Unable to create employee." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const id = String(body.id || "");
    const active = body.active;
    const name = body.name === undefined ? undefined : String(body.name).trim();

    if (!id) return NextResponse.json({ error: "Employee ID is required." }, { status: 400 });
    const update: Record<string, unknown> = { updatedAt: Timestamp.now() };
    if (typeof active === "boolean") update.active = active;
    if (name !== undefined) {
      if (name.length < 2) return NextResponse.json({ error: "Enter a valid name." }, { status: 400 });
      update.name = name;
    }

    await getAdminDb().collection("employees").doc(id).update(update);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authError(error) || NextResponse.json({ error: "Unable to update employee." }, { status: 500 });
  }
}
