import { NextRequest } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

export async function requireAdmin(request: NextRequest) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new Error("UNAUTHORIZED");
  }

  const token = header.slice(7);
  const decoded = await getAdminAuth().verifyIdToken(token);
  const adminDoc = await getAdminDb().collection("admins").doc(decoded.uid).get();

  if (!adminDoc.exists || adminDoc.data()?.role !== "admin") {
    throw new Error("FORBIDDEN");
  }

  return decoded;
}
