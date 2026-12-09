import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import DashboardLayout from "@/components/DashboardLayout";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";

const SESSION_COOKIE_NAME = "cyborg_session";

export default async function StudentListLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) redirect("/login?next=%2Fstudent-list");

  try {
    const { uid, email } = await adminAuth.verifySessionCookie(sessionCookie, true);
    const [adminSnapshot, trainerSnapshot] = await Promise.all([
      adminDb.collection("admins").doc(uid).get(),
      adminDb.collection("trainers").doc(uid).get(),
    ]);

    const roleSnapshot = adminSnapshot.exists ? adminSnapshot : trainerSnapshot;
    const role = adminSnapshot.exists ? "admin" : "trainer";
    const userData = roleSnapshot.data();

    if (
      !roleSnapshot.exists ||
      userData?.status === "pending" ||
      userData?.status === "inactive"
    ) {
      redirect("/login?next=%2Fstudent-list");
    }

    const name =
      userData?.name ||
      userData?.fullName ||
      userData?.username ||
      email?.split("@")[0];

    return (
      <div className="flex min-h-screen flex-col">
        <div className="flex flex-1">
          <DashboardLayout role={role} name={name}>
            {children}
          </DashboardLayout>
        </div>
      </div>
    );
  } catch {
    redirect("/login?next=%2Fstudent-list");
  }
}
