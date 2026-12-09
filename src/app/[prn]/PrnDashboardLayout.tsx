"use client";

import React from "react";
import { usePathname } from "next/navigation";
import DashboardLayout from "@/components/DashboardLayout";

const KNOWN_ROOTS = new Set([
  "admin-dashboard",
  "trainer-dashboard",
  "student-dashboard",
  "blogs",
  "classroom-courses",
  "online-courses",
  "create-user",
  "login",
  "about",
  "contact-us",
  "events",
  "gallery",
  "registration",
  "privacy-policy",
  "terms-conditions",
  "media",
  "student-list",
  "api",
]);

export default function PrnDashboardLayout({
  children,
  role,
  name,
}: {
  children: React.ReactNode;
  role: "admin" | "trainer" | "student";
  name?: string;
}) {
  const pathname = usePathname();
  const linkOverrides = {
    "Student List": {
      activeWhen: () => {
        const first = (pathname.split("/")[1] || "").trim();
        return Boolean(first) && !KNOWN_ROOTS.has(first);
      },
    },
  };

  return (
    <DashboardLayout role={role} name={name} linkOverrides={linkOverrides}>
      {children}
    </DashboardLayout>
  );
}
