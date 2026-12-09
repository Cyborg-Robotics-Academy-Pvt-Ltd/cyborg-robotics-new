import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import PrnDashboardLayout from "./PrnDashboardLayout";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

const SESSION_COOKIE_NAME = "cyborg_session";

export default async function StudentPrnLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ prn: string }>;
}) {
  const { prn } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    redirect(`/login?next=${encodeURIComponent(`/${prn}`)}`);
  }

  const [adminSnapshot, trainerSnapshot, studentSnapshot, email] = await (async () => {
    try {
      const { uid, email } = await adminAuth.verifySessionCookie(sessionCookie, true);
      return await Promise.all([
        adminDb.collection("admins").doc(uid).get(),
        adminDb.collection("trainers").doc(uid).get(),
        adminDb.collection("students").doc(uid).get(),
        Promise.resolve(email),
      ]);
    } catch {
      redirect(`/login?next=${encodeURIComponent(`/${prn}`)}`);
    }
  })();

  const isStaff = adminSnapshot.exists || trainerSnapshot.exists;
  const studentData = studentSnapshot.data();
  const ownsStudentRecord =
    studentSnapshot.exists &&
    String(studentData?.PrnNumber || studentData?.prnNumber || "").toLowerCase() ===
      prn.toLowerCase();
  const staffData = adminSnapshot.exists
    ? adminSnapshot.data()
    : trainerSnapshot.data();
  const activeStaff =
    isStaff && staffData?.status !== "pending" && staffData?.status !== "inactive";
  const activeStudent =
    ownsStudentRecord &&
    studentData?.status !== "pending" &&
    studentData?.status !== "inactive";

  if (!activeStaff && !activeStudent) {
    if (studentSnapshot.exists) redirect("/student-dashboard");
    notFound();
  }

  const role = adminSnapshot.exists
    ? "admin"
    : trainerSnapshot.exists
      ? "trainer"
      : "student";
  const userData = activeStaff ? staffData : studentData;
  const name =
    userData?.name || userData?.fullName || userData?.username || email?.split("@")[0];
  return (
    <PrnDashboardLayout role={role} name={name}>
      {children}
    </PrnDashboardLayout>
  );
}
