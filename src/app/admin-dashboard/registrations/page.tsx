"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  query,
  where,
} from "firebase/firestore";
import { app, auth } from "@/lib/firebase";
import {
  cachedFirestoreRead,
  invalidateFirestoreReadCache,
} from "@/lib/firestore-read-cache";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { FaWhatsapp } from "react-icons/fa";
import { normalizePaymentStatus } from "@/lib/payment-status";
import { generateCompetitionHallTicketNumber } from "@/lib/codefest-registration-validation";
import courses from "../../../../utils/courses";

// ─── Types ────────────────────────────────────────────────────────────────────

type FirestoreTimestampLike = { toDate: () => Date };
type FirestoreRecord = Record<string, any>;
type RegistrationFilter =
  | "all"
  | "new"
  | "renewal"
  | "workshop"
  | "competition"
  | "other";

interface UnifiedRegistration {
  id: string;
  registrationType: Exclude<RegistrationFilter, "all">;
  firestoreId?: string;
  paymentDocId?: string;
  orderId?: string;
  dateOfRegistration?: string;
  createdAt?: FirestoreTimestampLike | string;
  name?: string;
  age?: string;
  schoolName?: string;
  className?: string;
  prn?: string;
  parentName?: string;
  email?: string;
  contact?: string;
  location?: string;
  address?: string;
  programName?: string;
  programDetail?: string;
  paymentType?: string;
  paymentStatus?: string;
  amount?: number | string;
  remark?: string;
  extraDetails?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const STATUS_OPTIONS = ["FAILED", "PENDING", "SUCCESS", "CASH_PAY"] as const;
const CENTER_OPTIONS = [
  "KALYANI NAGAR",
  "VIMAN NAGAR",
  "MAGARPATTA",
  "KHARADI",
] as const;

const COURSES_BY_CENTER: Record<(typeof CENTER_OPTIONS)[number], string[]> = {
  "KALYANI NAGAR": courses,
  "VIMAN NAGAR": courses,
  MAGARPATTA: courses,
  KHARADI: courses,
};

const FILTER_OPTIONS: Array<{ value: RegistrationFilter; label: string }> = [
  { value: "all", label: "All Registrations" },
  { value: "new", label: "New Registration" },
  { value: "renewal", label: "Renewal" },
  { value: "workshop", label: "Workshop Registration" },
  { value: "competition", label: "Competition Registration" },
  { value: "other", label: "Other" },
];

const TYPE_LABELS: Record<UnifiedRegistration["registrationType"], string> = {
  new: "New",
  renewal: "Renewal",
  workshop: "Workshop",
  competition: "Competition",
  other: "Other",
};

const TYPE_STYLES: Record<UnifiedRegistration["registrationType"], string> = {
  new: "bg-blue-100 text-blue-800",
  renewal: "bg-purple-100 text-purple-800",
  workshop: "bg-cyan-100 text-cyan-800",
  competition: "bg-red-100 text-red-800",
  other: "bg-slate-100 text-slate-800",
};

// ─── Helper: Expanded row field ───────────────────────────────────────────────

const Field = ({
  label,
  value,
  mono,
  highlight,
}: {
  label: string;
  value?: string | number;
  mono?: boolean;
  highlight?: boolean;
}) => {
  if (!value && value !== 0) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
        {label}
      </span>
      <span
        className={[
          "text-xs break-words",
          mono ? "font-mono" : "",
          highlight ? "text-emerald-700 font-semibold" : "text-gray-700",
        ].join(" ")}
      >
        {String(value)}
      </span>
    </div>
  );
};

// ─── Pure helpers ─────────────────────────────────────────────────────────────

const normalizeText = (value: unknown) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const NEW_REGISTRATION_PROGRAMS: Record<string, string> = {
  regular: "Regular Course",
  camp: "Summer Camp",
  yearlong: "Year-Long Program",
};

const getNewRegistrationProgramName = (
  record: FirestoreRecord,
  draft: FirestoreRecord,
  course: FirestoreRecord,
) => {
  const programKey = normalizeText(
    pickFirstValue(
      record.selectedCourseKey,
      record.courseKey,
      draft.selectedCourseKey,
      course.key,
    ),
  );
  const programFromKey = NEW_REGISTRATION_PROGRAMS[programKey];
  if (programFromKey) return programFromKey;

  const savedProgramLabels = [
    record.selectedCourseName,
    record.courseName,
    draft.selectedCourseName,
    course.name,
  ];
  return (
    savedProgramLabels.find(
      (name) =>
        typeof name === "string" &&
        Object.values(NEW_REGISTRATION_PROGRAMS).some(
          (label) => normalizeText(label) === normalizeText(name),
        ),
    ) || ""
  );
};

const normalizeEmail = (value: unknown) =>
  String(value || "")
    .trim()
    .toLowerCase();

const pickFirstValue = <T,>(...values: T[]): T | undefined =>
  values.find((value) => {
    if (value === null || value === undefined) return false;
    if (typeof value === "string") return value.trim().length > 0;
    return true;
  });

const isFirestoreTimestampLike = (
  value: unknown,
): value is FirestoreTimestampLike =>
  typeof value === "object" &&
  value !== null &&
  "toDate" in value &&
  typeof (value as FirestoreTimestampLike).toDate === "function";

const normalizeAdminPaymentStatus = (status?: string | null) => {
  const raw = String(status || "")
    .trim()
    .toUpperCase();
  if (raw === "CASH_PAY" || raw === "CASH PAY" || raw === "CASH")
    return "CASH_PAY";
  if (raw === "NEW") return "PENDING";
  if (raw === "PENDING_PAYMENT") return "PENDING_PAYMENT";
  if (raw === "CONFIRMED" || raw === "PAID") return "SUCCESS";
  return normalizePaymentStatus(raw);
};

const getStatusPriority = (status?: string | null) => {
  const normalized = normalizeAdminPaymentStatus(status);
  if (
    normalized === "SUCCESS" ||
    normalized === "CHARGED" ||
    normalized === "CASH_PAY"
  ) {
    return 3;
  }
  if (normalized === "FAILED") {
    return 2;
  }
  if (normalized === "PENDING" || normalized === "PENDING_PAYMENT") {
    return 1;
  }
  return 0;
};

const resolvePaymentStatus = (
  fallbackStatus?: string | null,
  paymentDoc?: FirestoreRecord | null,
) => {
  const paymentStatusFromDoc = normalizeAdminPaymentStatus(
    paymentDoc?.status ||
      paymentDoc?.paymentStatus ||
      paymentDoc?.payment_status ||
      paymentDoc?.paymentState ||
      null,
  );
  const fallbackStatusNormalized = normalizeAdminPaymentStatus(fallbackStatus);

  if (
    paymentStatusFromDoc === "SUCCESS" ||
    paymentStatusFromDoc === "CHARGED" ||
    paymentStatusFromDoc === "CASH_PAY" ||
    paymentStatusFromDoc === "FAILED"
  ) {
    return paymentStatusFromDoc;
  }

  if (
    fallbackStatusNormalized === "SUCCESS" ||
    fallbackStatusNormalized === "CHARGED" ||
    fallbackStatusNormalized === "CASH_PAY" ||
    fallbackStatusNormalized === "FAILED"
  ) {
    return fallbackStatusNormalized;
  }

  return paymentStatusFromDoc || fallbackStatusNormalized;
};

const getPaymentStatusColor = (status?: string) => {
  switch (normalizeAdminPaymentStatus(status)) {
    case "SUCCESS":
    case "CASH_PAY":
      return "bg-emerald-100 text-emerald-800";
    case "FAILED":
      return "bg-red-100 text-red-800";
    default:
      return "bg-amber-100 text-amber-800";
  }
};

const formatPaymentStatusLabel = (paymentStatus?: string) => {
  const normalized = normalizeAdminPaymentStatus(paymentStatus);
  if (normalized === "CASH_PAY") return "Cash Pay";
  return normalized === "PENDING_PAYMENT"
    ? "PENDING"
    : normalized.replace(/_/g, " ");
};

const isWhatsAppFollowUpStatus = (paymentStatus?: string) => {
  const normalized = normalizeAdminPaymentStatus(paymentStatus);
  return (
    normalized === "FAILED" ||
    normalized === "PENDING" ||
    normalized === "PENDING_PAYMENT"
  );
};

const getWhatsAppPhoneNumber = (contact?: string) => {
  const digits = String(contact || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0"))
    return `91${digits.slice(1)}`;
  return digits;
};

const getWhatsAppFollowUpLink = (registration: UnifiedRegistration) => {
  const phoneNumber = getWhatsAppPhoneNumber(registration.contact);
  if (!phoneNumber) return "";

  const status = formatPaymentStatusLabel(
    registration.paymentStatus,
  ).toLowerCase();
  const studentName = registration.name || "your child";
  const programName = registration.programName || "the registration";
  const orderText = registration.orderId
    ? ` Order ID: ${registration.orderId}.`
    : "";
  const message = `Hi, this is Cyborg Robotics. We would like to confirm whether the payment for ${studentName} - ${programName} has been completed.${orderText} If the payment has been made, please send us a screenshot of the transaction so we can verify it and update the payment status. If you have not completed the payment yet or need any assistance, please let us know.`;

  return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
};

const isCompetitionRecord = (record: FirestoreRecord) => {
  const paymentFlow = normalizeText(record.paymentFlow);
  const competitionName = normalizeText(
    record.competitionName ||
      record.courseName ||
      record.selectedCourseName ||
      record.competition?.name,
  );
  const competitionKey = normalizeText(
    record.competitionKey || record.courseKey || record.competition?.key,
  );
  return (
    paymentFlow === "competition" ||
    Boolean(record.competitionRegistrationDraft) ||
    Boolean(record.competition) ||
    competitionKey.includes("codefest") ||
    competitionName.includes("codefest") ||
    competitionName.includes("mazechallenge")
  );
};

const isWorkshopRecord = (record: FirestoreRecord) =>
  normalizeText(record.paymentFlow) === "workshop" ||
  Boolean(record.workshopRegistrationDraft) ||
  Boolean(record.workshop);

const isRenewalRecord = (record: FirestoreRecord) =>
  normalizeText(record.paymentFlow) === "renewal" ||
  normalizeText(record.paymentType) === "renewal" ||
  normalizeText(record.courseKey) === "renewal" ||
  Boolean(record.renewalDraft);

const isStudentRegistrationRecord = (record: FirestoreRecord) =>
  !isWorkshopRecord(record) && !isCompetitionRecord(record);

const parseRegistrationDate = (value: string): Date | null => {
  const trimmed = value.trim();
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDate) {
    const [, year, month, day] = isoDate;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    return parsed.getFullYear() === Number(year) &&
      parsed.getMonth() === Number(month) - 1 &&
      parsed.getDate() === Number(day)
      ? parsed
      : null;
  }

  const indianDate = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (indianDate) {
    const [, day, month, year] = indianDate;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    return parsed.getFullYear() === Number(year) &&
      parsed.getMonth() === Number(month) - 1 &&
      parsed.getDate() === Number(day)
      ? parsed
      : null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatRegistrationDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);

const formatStoredRegistrationDate = (value: string): string | null => {
  const trimmed = value.trim();
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDate) {
    const [, year, month, day] = isoDate;
    if (!parseRegistrationDate(trimmed)) return null;
    return formatRegistrationDate(
      new Date(Number(year), Number(month) - 1, Number(day)),
    );
  }

  const indianDate = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (indianDate) {
    const [, day, month, year] = indianDate;
    if (!parseRegistrationDate(trimmed)) return null;
    return formatRegistrationDate(
      new Date(Number(year), Number(month) - 1, Number(day)),
    );
  }

  const parsed = parseRegistrationDate(trimmed);
  return parsed ? formatRegistrationDate(parsed) : null;
};

const getDisplayDate = (registration: UnifiedRegistration) => {
  if (registration.dateOfRegistration) {
    const formattedDate = formatStoredRegistrationDate(registration.dateOfRegistration);
    if (formattedDate) return formattedDate;
    return registration.dateOfRegistration;
  }
  if (isFirestoreTimestampLike(registration.createdAt)) {
    return formatRegistrationDate(registration.createdAt.toDate());
  }
  if (typeof registration.createdAt === "string") {
    const parsedDate = parseRegistrationDate(registration.createdAt);
    if (parsedDate) return formatRegistrationDate(parsedDate);
  }
  return "-";
};

const getRegistrationDateValue = (registration: UnifiedRegistration) => {
  if (registration.dateOfRegistration) {
    const parsed = parseRegistrationDate(registration.dateOfRegistration);
    if (parsed) return parsed.getTime();
  }
  if (isFirestoreTimestampLike(registration.createdAt))
    return registration.createdAt.toDate().getTime();
  if (typeof registration.createdAt === "string") {
    const parsed = parseRegistrationDate(registration.createdAt);
    if (parsed) return parsed.getTime();
  }
  return Number.NEGATIVE_INFINITY;
};

const mergeRegistrationRecords = (
  base: UnifiedRegistration,
  incoming: UnifiedRegistration,
): UnifiedRegistration => {
  const merged = {
    ...base,
    ...Object.fromEntries(
      Object.entries(incoming).filter(([, value]) => {
        if (value === null || value === undefined) return false;
        if (typeof value === "string") return value.trim().length > 0;
        return true;
      }),
    ),
    id: base.id,
    firestoreId: base.firestoreId || incoming.firestoreId,
    paymentDocId: incoming.paymentDocId || base.paymentDocId,
    // Keep the date from the registration record; payment-attempt documents
    // can be created earlier and must not replace the actual registration date.
    dateOfRegistration: base.dateOfRegistration || incoming.dateOfRegistration,
    createdAt: base.createdAt || incoming.createdAt,
  };

  const baseStatus = normalizeAdminPaymentStatus(base.paymentStatus);
  const incomingStatus = normalizeAdminPaymentStatus(incoming.paymentStatus);

  if (getStatusPriority(baseStatus) >= getStatusPriority(incomingStatus)) {
    merged.paymentStatus = baseStatus || incomingStatus;
  } else {
    merged.paymentStatus = incomingStatus || baseStatus;
  }

  // Same for amount: if we have a success status, make sure we have the amount
  if (
    merged.paymentStatus === "SUCCESS" ||
    merged.paymentStatus === "CHARGED"
  ) {
    merged.amount = incoming.amount || base.amount;
  }

  return merged;
};

// ─── Normalizers ──────────────────────────────────────────────────────────────

const normalizeNewRegistration = (
  record: FirestoreRecord,
  id: string,
  paymentDoc?: FirestoreRecord | null,
): UnifiedRegistration => {
  const draft = record.registrationDraft || {};
  const course = record.course || {};
  const studentData = record.studentData || {};
  const parentData = record.parentData || {};
  return {
    id,
    registrationType: "new",
    orderId: record.orderId || "",
    name:
      record.studentName ||
      draft.studentName ||
      studentData.studentName ||
      studentData.fullName ||
      "",
    age:
      String(
        pickFirstValue(
          record.currentAge,
          draft.currentAge,
          studentData.currentAge,
          "",
        ),
      ) || "",
    schoolName:
      record.schoolName || draft.schoolName || studentData.schoolName || "",
    className: record.class || draft.class || studentData.class || "",
    parentName:
      record.primaryParentName ||
      draft.primaryParentName ||
      parentData.primaryParentName ||
      "",
    email:
      record.primaryParentEmail ||
      record.parentEmail ||
      draft.primaryParentEmail ||
      parentData.primaryParentEmail ||
      "",
    contact:
      record.primaryParentContact ||
      record.parentPhone ||
      draft.primaryParentContact ||
      parentData.primaryParentContact ||
      "",
    location: record.location || draft.location || "",
    address:
      record.permanentAddress ||
      draft.permanentAddress ||
      record.currentAddress ||
      draft.currentAddress ||
      "",
    programName: getNewRegistrationProgramName(record, draft, course),
    paymentType: record.paymentType || draft.paymentType || "",
    paymentStatus: resolvePaymentStatus(
      record.paymentStatus || record.status,
      paymentDoc,
    ),
    amount:
      record.paidAmount ||
      draft.paidAmount ||
      record.amount ||
      record.selectedCourseFee ||
      draft.selectedCourseFee ||
      course.price ||
      "",
    remark: record.paymentRemark || draft.paymentRemark || record.remark || "",
    dateOfRegistration:
      record.dateOfRegistration ||
      draft.dateOfRegistration ||
      record.registrationDate ||
      "",
    createdAt: record.createdAt,
  };
};

const normalizeRenewal = (
  record: FirestoreRecord,
  id: string,
  paymentDoc?: FirestoreRecord | null,
): UnifiedRegistration => {
  const paidAmount = pickFirstValue(
    record.paidAmount,
    record.amountPaid,
    record.amount,
    "",
  );
  const paymentStatus = pickFirstValue(
    record.paymentStatus,
    record.payment_status,
    record.status === "confirmed" ? "SUCCESS" : record.status,
    paidAmount ? "SUCCESS" : "PENDING",
  );
  return {
    id,
    registrationType: "renewal",
    orderId: record.orderId || "",
    name: record.studentName || "",
    prn:
      record.studentRegistrationNo ||
      record.studentPRN ||
      record.PrnNumber ||
      record.prnNumber ||
      record.prn ||
      "",
    schoolName: record.schoolName || "",
    className: record.class || "",
    parentName: record.primaryParentName || "",
    email: record.parentEmail || record.primaryParentEmail || "",
    contact: record.contactNumber || record.primaryParentContact || "",
    location: record.location || record.center || record.branch || "",
    programName:
      record.selectedCourseName ||
      record.courseName ||
      record.course ||
      record.courseType ||
      "Renewal",
    programDetail: [
      record.preferredDay
        ? `Day: ${Array.isArray(record.preferredDay) ? record.preferredDay.join(", ") : record.preferredDay}`
        : "",
      record.preferredTime || record.preferredBatch
        ? `Batch: ${record.preferredTime || record.preferredBatch}`
        : "",
    ]
      .filter(Boolean)
      .join(" | "),
    paymentType: record.paymentType || record.modeOfPayment || "",
    paymentStatus: resolvePaymentStatus(paymentStatus, paymentDoc),
    amount: paidAmount || "",
    remark: record.paymentRemark || record.remark || "",
    dateOfRegistration: record.dateOfRegistration || record.dateOfJoining || "",
    createdAt: record.createdAt,
  };
};

const normalizeWorkshop = (
  record: FirestoreRecord,
  id: string,
  paymentDoc?: FirestoreRecord | null,
): UnifiedRegistration => {
  const draft = record.workshopRegistrationDraft || {};
  const workshop = record.workshop || {};

  // Normalize status: treat "confirmed" as "SUCCESS" for display consistency
  const rawStatus = record.paymentStatus || record.status || "";
  const statusToNormalize =
    rawStatus.toLowerCase() === "confirmed" ? "SUCCESS" : rawStatus;

  const normalizedPaymentStatus = normalizeAdminPaymentStatus(
    statusToNormalize ||
      (record.paymentType === "booking-request" ||
      record.source === "workshops-page"
        ? "PENDING_PAYMENT"
        : "") ||
      "",
  );
  const paidAmount =
    record.paidAmount ??
    (normalizedPaymentStatus === "SUCCESS" ||
    normalizedPaymentStatus === "CHARGED"
      ? record.amount
      : "");
  return {
    id,
    registrationType: "workshop",
    orderId: record.orderId || "",
    name: record.childName || record.studentName || draft.childName || "",
    age: String(
      pickFirstValue(record.age, record.currentAge, draft.age, "") ?? "",
    ),
    email:
      record.email ||
      record.parentEmail ||
      record.primaryParentEmail ||
      draft.email ||
      "",
    contact:
      record.contactNumber ||
      record.parentPhone ||
      record.primaryParentContact ||
      draft.contactNumber ||
      "",
    location: [record.city || draft.city, record.area || draft.area]
      .filter(Boolean)
      .join(", "),
    programName:
      record.workshopName ||
      record.selectedCourseName ||
      record.courseName ||
      workshop.name ||
      "",
    paymentType: record.paymentType || "",
    paymentStatus: resolvePaymentStatus(normalizedPaymentStatus, paymentDoc),
    amount: paidAmount || record.workshopFee || workshop.fee || "",
    remark: record.paymentRemark || "",
    dateOfRegistration:
      record.dateOfRegistration || "",
    createdAt: record.createdAt,
  };
};

const normalizeCompetition = (
  record: FirestoreRecord,
  id: string,
  paymentDoc?: FirestoreRecord | null,
): UnifiedRegistration => {
  const draft = record.competitionRegistrationDraft || {};
  const competition = record.competition || {};

  // Normalize status: treat "confirmed" as "SUCCESS" for display consistency
  const rawStatus = record.paymentStatus || record.status || "";
  const statusToNormalize =
    rawStatus.toLowerCase() === "confirmed" ? "SUCCESS" : rawStatus;

  const normalizedPaymentStatus =
    normalizeAdminPaymentStatus(statusToNormalize);

  const hallTicket =
    record.hallTicketNumber ||
    record.competitionId ||
    draft.hallTicketNumber ||
    (record.orderId ? generateCompetitionHallTicketNumber(record.orderId) : "");
  const paidAmount =
    record.paidAmount ??
    (normalizedPaymentStatus === "SUCCESS" ||
    normalizedPaymentStatus === "CHARGED"
      ? record.amount
      : "");
  return {
    id,
    registrationType: "competition",
    orderId: record.orderId || "",
    name: record.fullName || record.studentName || draft.fullName || "",
    className: record.gradeClass || draft.gradeClass || "",
    schoolName:
      record.schoolName ||
      record.institutionName ||
      draft.schoolName ||
      draft.institutionName ||
      "",
    parentName: record.parentGuardianName || draft.parentGuardianName || "",
    email:
      record.parentEmailAddress ||
      record.parentEmail ||
      record.primaryParentEmail ||
      draft.parentEmailAddress ||
      record.studentEmailAddress ||
      draft.studentEmailAddress ||
      "",
    contact:
      record.parentGuardianContactNumber ||
      record.parentPhone ||
      record.primaryParentContact ||
      draft.parentGuardianContactNumber ||
      "",
    location: record.cityState || draft.cityState || "",
    address:
      record.fullResidentialAddress || draft.fullResidentialAddress || "",
    programName:
      record.competitionName || record.courseName || competition.name || "",
    programDetail: hallTicket ? `Hall Ticket: ${hallTicket}` : "",
    paymentType: record.paymentType || "",
    paymentStatus: resolvePaymentStatus(normalizedPaymentStatus, paymentDoc),
    amount: paidAmount || record.registrationFee || competition.fee || "",
    remark: record.paymentRemark || "",
    extraDetails: [
      record.deviceAvailableForCompetition ||
      draft.deviceAvailableForCompetition
        ? `Device: ${record.deviceAvailableForCompetition || draft.deviceAvailableForCompetition}`
        : "",
      record.preferredCodingPlatform || draft.preferredCodingPlatform
        ? `Platform: ${record.preferredCodingPlatform || draft.preferredCodingPlatform}`
        : "",
    ]
      .filter(Boolean)
      .join(" | "),
    dateOfRegistration:
      record.dateOfRegistration || "",
    createdAt: record.createdAt,
  };
};

const normalizeOther = (
  record: FirestoreRecord,
  id: string,
  paymentDoc?: FirestoreRecord | null,
): UnifiedRegistration => ({
  id,
  registrationType: "other",
  orderId: record.orderId || "",
  name: record.studentName || "",
  programName:
    record.selectedCourseName || record.courseName || record.course || "Other",
  paymentType: record.paymentType || "other",
  paymentStatus: resolvePaymentStatus(
    record.paymentStatus || record.status || "PENDING",
    paymentDoc,
  ),
  amount: record.paidAmount || record.amount || "",
  remark: record.paymentRemark || record.remark || "",
  dateOfRegistration:
    record.dateOfRegistration || "",
  createdAt: record.createdAt,
});

// ─── Page Component ───────────────────────────────────────────────────────────

const Page = () => {
  const [registrations, setRegistrations] = useState<UnifiedRegistration[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState<RegistrationFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [exporting, setExporting] = useState(false);
  const [removingRegistrationId, setRemovingRegistrationId] = useState<
    string | null
  >(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [creatingRegistrationId, setCreatingRegistrationId] = useState<
    string | null
  >(null);
  const [selectedCenterByRegistration, setSelectedCenterByRegistration] =
    useState<Record<string, string>>({});
  const [selectedCourseByRegistration, setSelectedCourseByRegistration] =
    useState<Record<string, string>>({});
  const [selectedTrainerByRegistration, setSelectedTrainerByRegistration] =
    useState<Record<string, string>>({});
  const [courseNumberByRegistration, setCourseNumberByRegistration] = useState<
    Record<string, string>
  >({});
  const [trainers, setTrainers] = useState<Array<{ id: string; name: string }>>(
    [],
  );
  const [existingStudentsByEmail, setExistingStudentsByEmail] = useState<
    Record<string, boolean>
  >({});
  const [registrationConfirmations, setRegistrationConfirmations] = useState<
    Record<string, string>
  >({});
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<{
    key: keyof UnifiedRegistration;
    direction: "asc" | "desc";
  }>({ key: "dateOfRegistration", direction: "desc" });

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchRegistrations = useCallback(async (force = false) => {
    try {
      setLoading(true);
      setError(null);
      const firestore = getFirestore(app);
      const [
        registrationsSnapshot,
        renewalsSnapshot,
        otherRegistrationsSnapshot,
        workshopRegistrationsSnapshot,
        competitionRegistrationsSnapshot,
        paymentsSnapshot,
      ] = await Promise.all([
        cachedFirestoreRead(
          "admin:registrations",
          () => getDocs(collection(firestore, "registrations")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:renewals",
          () => getDocs(collection(firestore, "renewals")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:other-registrations",
          () => getDocs(collection(firestore, "otherRegistrations")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:workshop-registrations",
          () => getDocs(collection(firestore, "workshopRegistrations")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:competition-registrations",
          () => getDocs(collection(firestore, "competitionRegistrations")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:payments",
          () => getDocs(collection(firestore, "payments")),
          { force },
        ),
      ]);

      const rows: UnifiedRegistration[] = [];
      const mergedByTypeAndOrder = new Map<string, UnifiedRegistration>();
      const paymentLookup = new Map<string, FirestoreRecord>();

      paymentsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        const orderId = String(data.orderId || "").trim();
        if (orderId) {
          paymentLookup.set(orderId, data);
        }
      });

      const appendMerged = (item: UnifiedRegistration) => {
        const key = `${item.registrationType}-${item.orderId || item.id}`;
        const existing = mergedByTypeAndOrder.get(key);
        mergedByTypeAndOrder.set(
          key,
          existing ? mergeRegistrationRecords(existing, item) : item,
        );
      };

      registrationsSnapshot.docs
        .map((entry) => ({
          id: entry.id,
          data: entry.data() as FirestoreRecord,
        }))
        .forEach(({ id, data }) => {
          if (isRenewalRecord(data)) {
            appendMerged({
              ...normalizeRenewal(
                data,
                id,
                data.orderId ? paymentLookup.get(String(data.orderId)) : null,
              ),
              firestoreId: id,
            });
            return;
          }
          if (!isStudentRegistrationRecord(data)) return;
          appendMerged({
            ...normalizeNewRegistration(
              data,
              id,
              data.orderId ? paymentLookup.get(String(data.orderId)) : null,
            ),
            firestoreId: id,
          });
        });

      renewalsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        appendMerged({
          ...normalizeRenewal(
            data,
            entry.id,
            data.orderId ? paymentLookup.get(String(data.orderId)) : null,
          ),
          firestoreId: entry.id,
        });
      });

      otherRegistrationsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        rows.push({
          ...normalizeOther(
            data,
            entry.id,
            data.orderId ? paymentLookup.get(String(data.orderId)) : null,
          ),
          firestoreId: entry.id,
        });
      });

      workshopRegistrationsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        appendMerged({
          ...normalizeWorkshop(
            data,
            entry.id,
            data.orderId ? paymentLookup.get(String(data.orderId)) : null,
          ),
          firestoreId: entry.id,
        });
      });

      competitionRegistrationsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        appendMerged({
          ...normalizeCompetition(
            data,
            entry.id,
            data.orderId ? paymentLookup.get(String(data.orderId)) : null,
          ),
          firestoreId: entry.id,
        });
      });

      paymentsSnapshot.docs.forEach((entry) => {
        const data = entry.data() as FirestoreRecord;
        const paymentRecord = data.orderId
          ? paymentLookup.get(String(data.orderId))
          : data;
        if (isRenewalRecord(data)) {
          appendMerged({
            ...normalizeRenewal(data, `payment-${entry.id}`, paymentRecord),
            paymentDocId: entry.id,
          });
          return;
        }
        if (data.paymentFlow === "workshop") {
          appendMerged({
            ...normalizeWorkshop(data, `payment-${entry.id}`, paymentRecord),
            paymentDocId: entry.id,
          });
          return;
        }
        if (data.paymentFlow === "competition") {
          appendMerged({
            ...normalizeCompetition(data, `payment-${entry.id}`, paymentRecord),
            paymentDocId: entry.id,
          });
          return;
        }
        if (data.paymentFlow === "other") {
          appendMerged({
            ...normalizeOther(data, `payment-${entry.id}`, paymentRecord),
            paymentDocId: entry.id,
          });
          return;
        }
        if (isStudentRegistrationRecord(data)) {
          appendMerged({
            ...normalizeNewRegistration(
              data,
              `payment-${entry.id}`,
              paymentRecord,
            ),
            paymentDocId: entry.id,
          });
        }
      });

      setRegistrations([...Array.from(mergedByTypeAndOrder.values()), ...rows]);
    } catch (fetchError) {
      console.error("Error fetching unified registrations:", fetchError);
      setError("Failed to load registrations. Please try again later.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTrainers = useCallback(async () => {
    try {
      const firestore = getFirestore(app);
      const trainerSnapshot = await cachedFirestoreRead(
        "admin:trainers",
        () => getDocs(collection(firestore, "trainers")),
      );
      const trainerOptions = trainerSnapshot.docs
        .map((doc) => {
          const data = doc.data() as {
            name?: string;
            fullName?: string;
            email?: string;
          };
          const name = String(data.name || data.fullName || doc.id).trim();
          return { id: doc.id, name: name || doc.id };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      setTrainers(trainerOptions);
    } catch (trainerError) {
      console.error("Failed to load trainers:", trainerError);
    }
  }, []);

  useEffect(() => {
    void fetchRegistrations();
    void fetchTrainers();
  }, [fetchRegistrations, fetchTrainers]);

  // Keep a client-side cache of which registration emails already exist in `students`
  const fetchExistingStudentsByEmails = useCallback(
    async (emails: string[]) => {
      try {
        if (!emails || emails.length === 0) return;
        const firestore = getFirestore(app);
        const studentsRef = collection(firestore, "students");
        const found = new Set<string>();

        // Firestore 'in' supports up to 10 values per query
        for (let i = 0; i < emails.length; i += 10) {
          const chunk = emails.slice(i, i + 10);
          const q = query(studentsRef, where("email", "in", chunk));
          const snap = await getDocs(q);
          snap.forEach((d) => {
            const data = d.data() as FirestoreRecord;
            if (data?.email) found.add(normalizeEmail(data.email));
          });
        }

        setExistingStudentsByEmail((prev) => {
          const next = { ...prev };
          emails.forEach((e) => {
            const n = normalizeEmail(e);
            if (!n) return;
            next[n] = found.has(n);
          });
          return next;
        });
      } catch (err) {
        console.error("Error checking existing students by email:", err);
      }
    },
    [],
  );

  useEffect(() => {
    const emails = Array.from(
      new Set(
        registrations
          .map((r) => normalizeEmail(r.email))
          .filter((e) => e && e.length > 0),
      ),
    );
    if (emails.length === 0) {
      setExistingStudentsByEmail({});
      return;
    }
    void fetchExistingStudentsByEmails(emails);
  }, [registrations, fetchExistingStudentsByEmails]);

  // ── Derived data ───────────────────────────────────────────────────────────

  const filteredRegistrations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return registrations.filter((registration) => {
      const matchesType =
        activeFilter === "all" ||
        registration.registrationType === activeFilter;
      if (!matchesType) return false;
      if (!term) return true;
      return [
        registration.name,
        registration.prn,
        registration.parentName,
        registration.email,
        registration.contact,
        registration.schoolName,
        registration.className,
        registration.location,
        registration.programName,
        registration.programDetail,
        registration.paymentStatus,
        registration.orderId,
        registration.remark,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [activeFilter, registrations, searchTerm]);

  const sortedRegistrations = useMemo(() => {
    return [...filteredRegistrations].sort((a, b) => {
      if (sortConfig.key === "dateOfRegistration") {
        const aValue = getRegistrationDateValue(a);
        const bValue = getRegistrationDateValue(b);
        return sortConfig.direction === "asc"
          ? aValue - bValue
          : bValue - aValue;
      }
      const aValue = String(a[sortConfig.key] ?? "");
      const bValue = String(b[sortConfig.key] ?? "");
      return sortConfig.direction === "asc"
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue);
    });
  }, [filteredRegistrations, sortConfig]);

  const totalPages = Math.max(
    1,
    Math.ceil(sortedRegistrations.length / itemsPerPage),
  );

  const paginatedRegistrations = sortedRegistrations.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilter, searchTerm]);
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleSort = (key: keyof UnifiedRegistration) => {
    setSortConfig((prev) =>
      prev.key === key && prev.direction === "asc"
        ? { key, direction: "desc" }
        : { key, direction: "asc" },
    );
  };

  const handleRowClick = (id: string, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("select, button")) return;
    setExpandedRowId((prev) => (prev === id ? null : id));
  };

  const getSelectedCenter = (registration: UnifiedRegistration) =>
    selectedCenterByRegistration[registration.id] ||
    CENTER_OPTIONS.find((center) =>
      String(registration.location || "")
        .toUpperCase()
        .includes(center.split(" ")[0]),
    ) ||
    "";

  const getAvailableCourses = (center: string) =>
    COURSES_BY_CENTER[center as keyof typeof COURSES_BY_CENTER] || [];

  const getSelectedCourse = (registration: UnifiedRegistration) =>
    selectedCourseByRegistration[registration.id] ||
    (registration.programName &&
    getAvailableCourses(getSelectedCenter(registration)).includes(
      registration.programName,
    )
      ? registration.programName
      : "");

  const handleCenterSelect = (registrationId: string, center: string) => {
    const availableCourses = getAvailableCourses(center);
    setSelectedCenterByRegistration((current) => ({
      ...current,
      [registrationId]: center,
    }));
    setSelectedCourseByRegistration((current) => ({
      ...current,
      [registrationId]: availableCourses.includes(current[registrationId])
        ? current[registrationId]
        : "",
    }));
  };

  const handleRemoveRegistration = useCallback(
    async (registration: UnifiedRegistration) => {
      const confirmed = window.confirm(
        `Are you sure you want to remove ${registration.name || "this registration"}? This action cannot be undone.`,
      );
      if (!confirmed) return;

      const firestore = getFirestore(app);
      setRemovingRegistrationId(registration.id);
      try {
        const deletions: Promise<void>[] = [];
        if (registration.firestoreId) {
          const collectionName =
            registration.registrationType === "new"
              ? "registrations"
              : registration.registrationType === "renewal"
                ? "renewals"
                : registration.registrationType === "workshop"
                  ? "workshopRegistrations"
                  : registration.registrationType === "competition"
                    ? "competitionRegistrations"
                    : "otherRegistrations";
          deletions.push(
            deleteDoc(doc(firestore, collectionName, registration.firestoreId)),
          );
        }
        if (registration.paymentDocId) {
          deletions.push(
            deleteDoc(doc(firestore, "payments", registration.paymentDocId)),
          );
        } else if (
          registration.orderId &&
          registration.registrationType !== "renewal"
        ) {
          const paymentsQuery = query(
            collection(firestore, "payments"),
            where("orderId", "==", registration.orderId),
          );
          const paymentsSnapshot = await getDocs(paymentsQuery);
          paymentsSnapshot.forEach((paymentDoc) => {
            deletions.push(deleteDoc(paymentDoc.ref));
          });
        }
        await Promise.all(deletions);
        invalidateFirestoreReadCache();
        setRegistrations((current) =>
          current.filter((item) => item.id !== registration.id),
        );
        if (expandedRowId === registration.id) setExpandedRowId(null);
      } catch (removeError) {
        console.error("Failed to remove registration:", removeError);
      } finally {
        setRemovingRegistrationId(null);
      }
    },
    [expandedRowId],
  );

  const handleStatusChange = useCallback(
    async (registration: UnifiedRegistration, nextStatus: string) => {
      setUpdatingStatusId(registration.id);
      try {
        const response = await fetch("/api/admin/registration-payment-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: registration.orderId,
            paymentDocId: registration.paymentDocId,
            firestoreId: registration.firestoreId,
            registrationType: registration.registrationType,
            status: nextStatus,
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        let data: any;
        if (contentType.includes("application/json")) {
          data = await response.json();
        } else {
          const text = await response.text();
          throw new Error(
            `Unexpected non-JSON response from server: ${text.slice(0, 200)}`,
          );
        }

        if (!response.ok || !data.success)
          throw new Error(
            data.message || "Failed to update registration status",
          );
        invalidateFirestoreReadCache();
        setRegistrations((current) =>
          current.map((item) =>
            item.id === registration.id
              ? { ...item, paymentStatus: data.paymentStatus }
              : item,
          ),
        );
      } catch (statusError) {
        console.error("Failed to update registration status:", statusError);
      } finally {
        setUpdatingStatusId(null);
      }
    },
    [],
  );

  const handleCreateRegistration = useCallback(
    async (registration: UnifiedRegistration) => {
      const currentAuth = auth;
      const currentAdminUid = currentAuth?.currentUser?.uid;
      const center = getSelectedCenter(registration);
      const course = getSelectedCourse(registration);
      const trainerId = selectedTrainerByRegistration[registration.id] || "";
      const courseNumber = courseNumberByRegistration[registration.id] || "";
      const trainerName =
        trainers.find((trainer) => trainer.id === trainerId)?.name || "";

      setRegistrationConfirmations((current) => ({
        ...current,
        [registration.id]: "",
      }));

      if (!currentAdminUid) {
        setRegistrationConfirmations((current) => ({
          ...current,
          [registration.id]: "Admin session not found. Please log in again.",
        }));
        return;
      }

      if (!center || !course) {
        setRegistrationConfirmations((current) => ({
          ...current,
          [registration.id]: "Select a center and course first.",
        }));
        return;
      }

      setCreatingRegistrationId(registration.id);
      try {
        const response = await fetch("/api/admin/create-student-registration", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adminUid: currentAdminUid,
            center,
            course,
            trainerId,
            trainerName,
            courseNumber,
            registration,
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        let data: any;
        if (contentType.includes("application/json")) {
          data = await response.json();
        } else {
          const text = await response.text();
          throw new Error(
            `Unexpected non-JSON response from server: ${text.slice(0, 200)}`,
          );
        }

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to create registration");
        }

        invalidateFirestoreReadCache();
        setRegistrations((current) =>
          current.map((item) =>
            item.id === registration.id
              ? {
                  ...item,
                  prn: data.prnNumber,
                  location: center,
                  programName: course,
                  paymentStatus: "SUCCESS",
                }
              : item,
          ),
        );
        setRegistrationConfirmations((current) => ({
          ...current,
          [registration.id]: `Created successfully. PRN: ${data.prnNumber}. Temporary password: ${data.temporaryPassword}`,
        }));
        // Mark this email as having an existing student so UI updates immediately
        if (registration.email) {
          setExistingStudentsByEmail((prev) => ({
            ...prev,
            [normalizeEmail(registration.email)]: true,
          }));
        }
      } catch (createError: any) {
        console.error("Failed to create student registration:", createError);
        setRegistrationConfirmations((current) => ({
          ...current,
          [registration.id]:
            createError?.message || "Failed to create registration.",
        }));
      } finally {
        setCreatingRegistrationId(null);
      }
    },
    [
      selectedCenterByRegistration,
      selectedCourseByRegistration,
      selectedTrainerByRegistration,
      courseNumberByRegistration,
      trainers,
    ],
  );

  const exportToExcel = async () => {
    setExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Registrations");
      worksheet.columns = [
        { header: "Type", key: "type", width: 18 },
        { header: "Date", key: "date", width: 18 },
        { header: "Name", key: "name", width: 24 },
        { header: "PRN / Class", key: "classInfo", width: 18 },
        { header: "School", key: "schoolName", width: 28 },
        { header: "Program", key: "programName", width: 30 },
        { header: "Program Detail", key: "programDetail", width: 30 },
        { header: "Parent", key: "parentName", width: 24 },
        { header: "Email", key: "email", width: 28 },
        { header: "Contact", key: "contact", width: 18 },
        { header: "Location", key: "location", width: 24 },
        { header: "Payment Type", key: "paymentType", width: 18 },
        { header: "Payment Status", key: "paymentStatus", width: 18 },
        { header: "Amount", key: "amount", width: 14 },
        { header: "Order ID", key: "orderId", width: 24 },
        { header: "Remark", key: "remark", width: 30 },
      ];
      sortedRegistrations.forEach((registration) => {
        worksheet.addRow({
          type: TYPE_LABELS[registration.registrationType],
          date: getDisplayDate(registration),
          name: registration.name || "",
          classInfo: [
            registration.prn ? `PRN: ${registration.prn}` : "",
            registration.age ? `Age ${registration.age}` : "",
            registration.className,
          ]
            .filter(Boolean)
            .join(" / "),
          schoolName: registration.schoolName || "",
          programName: registration.programName || "",
          programDetail:
            [registration.programDetail, registration.extraDetails]
              .filter(Boolean)
              .join(" | ") || "",
          parentName: registration.parentName || "",
          email: registration.email || "",
          contact: registration.contact || "",
          location: registration.location || "",
          paymentType: registration.paymentType || "",
          paymentStatus: formatPaymentStatusLabel(registration.paymentStatus),
          amount: registration.amount || "",
          orderId: registration.orderId || "",
          remark: registration.remark || "",
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), "Registrations.xlsx");
    } finally {
      setExporting(false);
    }
  };

  // ── Sort columns config ────────────────────────────────────────────────────

  const tableColumns: Array<{
    key: string;
    label: string;
    sortable?: keyof UnifiedRegistration;
    width?: string;
  }> = [
    {
      key: "registrationType",
      label: "Type",
      sortable: "registrationType",
      width: "w-[100px]",
    },
    {
      key: "dateOfRegistration",
      label: "Date",
      sortable: "dateOfRegistration",
      width: "w-[90px]",
    },
    {
      key: "studentInfo",
      label: "Student / Participant",
      sortable: "name",
      width: "w-[200px]",
    },
    {
      key: "programName",
      label: "Program",
      sortable: "programName",
      width: "min-w-[180px]",
    },
    {
      key: "payment",
      label: "Payment",
      sortable: "paymentStatus",
      width: "w-[190px]",
    },
    {
      key: "registrationAction",
      label: "Create Registration",
      width: "min-w-[260px]",
    },
    { key: "amount", label: "Amount", sortable: "amount", width: "w-[90px]" },
    { key: "actions", label: "", width: "w-[48px]" },
  ];

  const SortIcon = ({ col }: { col: keyof UnifiedRegistration }) =>
    sortConfig.key === col ? (
      sortConfig.direction === "asc" ? (
        <ChevronUp size={13} className="text-red-600 shrink-0" />
      ) : (
        <ChevronDown size={13} className="text-red-600 shrink-0" />
      )
    ) : null;

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 px-4 py-8"
    >
      <div className="mx-auto max-w-7xl">
        <Card className="overflow-hidden rounded-2xl border-0 shadow-lg">
          {/* ── Header ── */}
          <CardHeader className="border-b-0 bg-gradient-to-r from-red-900 to-red-800 px-6 py-8">
            <div className="flex flex-col gap-6">
              <div>
                <CardTitle className="mb-1 text-3xl font-bold text-white">
                  Registrations
                </CardTitle>
                <p className="text-sm text-red-100">
                  {sortedRegistrations.length} registrations shown
                </p>
              </div>

              <div className="flex flex-col gap-3 xl:flex-row">
                {/* Search */}
                <div className="relative flex-1 xl:min-w-96 xl:flex-initial">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    placeholder="Search by name, contact, school, program, PRN, or order..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="rounded-lg border border-gray-200 bg-white py-2.5 pl-11 pr-10 shadow-sm transition-all focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Filter */}
                <Select
                  value={activeFilter}
                  onValueChange={(value) =>
                    setActiveFilter(value as RegistrationFilter)
                  }
                >
                  <SelectTrigger className="h-11 w-full rounded-lg border-gray-200 bg-white text-gray-700 sm:w-52">
                    <SelectValue placeholder="Filter registrations" />
                  </SelectTrigger>
                  <SelectContent>
                    {FILTER_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Actions */}
                <div className="flex gap-2">
                  <Button
                    onClick={() => fetchRegistrations(true)}
                    disabled={loading}
                    className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-red-800 shadow-sm transition-all hover:bg-gray-100"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                    />
                    <span className="hidden sm:inline">Refresh</span>
                  </Button>
                  <Button
                    onClick={exportToExcel}
                    disabled={exporting || sortedRegistrations.length === 0}
                    className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 text-white shadow-sm transition-all hover:bg-emerald-700"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span className="hidden sm:inline">
                      {exporting ? "Exporting..." : "Export"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </CardHeader>

          {/* ── Body ── */}
          <CardContent className="p-0">
            {loading ? (
              <div className="flex h-64 flex-col items-center justify-center bg-white">
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-red-600" />
                <p className="text-gray-500">Loading registrations...</p>
              </div>
            ) : error ? (
              <div className="border-l-4 border-red-500 bg-red-50 p-6 text-red-700">
                {error}
              </div>
            ) : paginatedRegistrations.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center bg-white text-gray-400">
                <Search className="mb-3 h-12 w-12 opacity-30" />
                <p>No registrations found.</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border-t border-gray-100">
                  <Table className="w-full">
                    {/* ── Table Head ── */}
                    <TableHeader className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50">
                      <TableRow>
                        {tableColumns.map((col) => (
                          // TableHead for Actions column
                          <TableHead
                            key={col.key}
                            className={[
                              "px-4 py-3 text-xs font-semibold text-gray-700",
                              col.sortable
                                ? "cursor-pointer transition-colors hover:bg-gray-100"
                                : "",
                              col.key === "actions"
                                ? "sticky right-0 z-20 bg-gray-50"
                                : "",
                              col.width ?? "",
                            ].join(" ")}
                          >
                            <div className="flex items-center gap-1.5">
                              <span>{col.label}</span>
                              {col.sortable && <SortIcon col={col.sortable} />}
                            </div>
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>

                    {/* ── Table Body ── */}
                    <TableBody>
                      {paginatedRegistrations.map((registration) => {
                        const rowKey = `${registration.registrationType}-${registration.id}`;
                        const isExpanded = expandedRowId === registration.id;
                        const whatsAppFollowUpLink = isWhatsAppFollowUpStatus(
                          registration.paymentStatus,
                        )
                          ? getWhatsAppFollowUpLink(registration)
                          : "";
                        const selectedCenter = getSelectedCenter(registration);
                        const availableCourses =
                          getAvailableCourses(selectedCenter);
                        const selectedCourse = getSelectedCourse(registration);
                        const selectedTrainer =
                          selectedTrainerByRegistration[registration.id] || "";
                        const selectedCourseNumber =
                          courseNumberByRegistration[registration.id] || "";
                        const canCreateStudentRegistration =
                          registration.registrationType === "new" &&
                          ["SUCCESS", "CASH_PAY"].includes(
                            normalizeAdminPaymentStatus(
                              registration.paymentStatus,
                            ),
                          );
                        const studentExists = Boolean(
                          existingStudentsByEmail[
                            normalizeEmail(registration.email)
                          ],
                        );
                        const registrationConfirmation =
                          registrationConfirmations[registration.id];

                        return (
                          <React.Fragment key={rowKey}>
                            {/* Main row */}
                            <TableRow
                              onClick={(e) =>
                                handleRowClick(registration.id, e)
                              }
                              className={[
                                "cursor-pointer border-b border-gray-100 transition-colors hover:bg-red-50",
                                isExpanded ? "bg-red-50" : "",
                              ].join(" ")}
                            >
                              {/* Type */}
                              <TableCell className="whitespace-nowrap px-4 py-3 text-sm">
                                <span
                                  className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${TYPE_STYLES[registration.registrationType]}`}
                                >
                                  {TYPE_LABELS[registration.registrationType]}
                                </span>
                              </TableCell>

                              {/* Date */}
                              <TableCell className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                                {getDisplayDate(registration)}
                              </TableCell>

                              {/* Student */}
                              <TableCell className="px-4 py-3">
                                <div className="flex items-start gap-2">
                                  <span className="mt-0.5 shrink-0 text-gray-400 transition-transform duration-200">
                                    <ChevronRight
                                      size={14}
                                      className={`transition-transform duration-200 ${isExpanded ? "rotate-90 text-red-600" : ""}`}
                                    />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-gray-900 text-sm">
                                      {registration.name || "—"}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                      {[
                                        registration.prn
                                          ? `PRN: ${registration.prn}`
                                          : "",
                                        registration.age
                                          ? `Age: ${registration.age}`
                                          : "",
                                        registration.className
                                          ? `Class: ${registration.className}`
                                          : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" · ") || "—"}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>

                              {/* Program */}
                              <TableCell className="px-4 py-3">
                                <p className="font-medium text-gray-900 text-sm truncate max-w-[200px]">
                                  {registration.programName || "—"}
                                </p>
                                {registration.programDetail && (
                                  <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[200px]">
                                    {registration.programDetail}
                                  </p>
                                )}
                              </TableCell>

                              {/* Payment */}
                              <TableCell className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <Select
                                    value={normalizeAdminPaymentStatus(
                                      registration.paymentStatus,
                                    )}
                                    onValueChange={(value) =>
                                      handleStatusChange(registration, value)
                                    }
                                    disabled={
                                      updatingStatusId === registration.id
                                    }
                                  >
                                    <SelectTrigger
                                      className={`w-[130px] border text-xs font-semibold shadow-none ${getPaymentStatusColor(registration.paymentStatus)}`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <SelectValue>
                                        {updatingStatusId === registration.id
                                          ? "Updating..."
                                          : formatPaymentStatusLabel(
                                              registration.paymentStatus,
                                            )}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {STATUS_OPTIONS.map((status) => (
                                        <SelectItem key={status} value={status}>
                                          {formatPaymentStatusLabel(status)}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {whatsAppFollowUpLink && (
                                    <Button
                                      asChild
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 w-8 rounded-full bg-emerald-50 p-0 text-emerald-600 transition-colors hover:bg-emerald-100 hover:text-emerald-700"
                                      aria-label="Message on WhatsApp"
                                      title="Message on WhatsApp"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <a
                                        href={whatsAppFollowUpLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        <FaWhatsapp className="h-4 w-4" />
                                      </a>
                                    </Button>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-400 mt-1.5">
                                  {registration.paymentType || "—"}
                                </p>
                              </TableCell>

                              {/* Create Registration */}
                              <TableCell className="px-4 py-3">
                                {registration.registrationType === "new" &&
                                studentExists ? (
                                  <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 border border-emerald-100">
                                    Student Registered
                                  </span>
                                ) : canCreateStudentRegistration ? (
                                  <div className="flex min-w-[240px] flex-col gap-2">
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                      <Select
                                        value={selectedCenter || undefined}
                                        onValueChange={(value) =>
                                          handleCenterSelect(
                                            registration.id,
                                            value,
                                          )
                                        }
                                      >
                                        <SelectTrigger
                                          className="h-9 border-gray-200 bg-white text-xs"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <SelectValue placeholder="Center" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {CENTER_OPTIONS.map((center) => (
                                            <SelectItem
                                              key={center}
                                              value={center}
                                            >
                                              {center}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>

                                      <Select
                                        value={selectedCourse || undefined}
                                        onValueChange={(value) =>
                                          setSelectedCourseByRegistration(
                                            (current) => ({
                                              ...current,
                                              [registration.id]: value,
                                            }),
                                          )
                                        }
                                        disabled={!selectedCenter}
                                      >
                                        <SelectTrigger
                                          className="h-9 border-gray-200 bg-white text-xs"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <SelectValue placeholder="Course" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {availableCourses.map((course) => (
                                            <SelectItem
                                              key={course}
                                              value={course}
                                            >
                                              {course}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                      <Select
                                        value={selectedTrainer || undefined}
                                        onValueChange={(value) =>
                                          setSelectedTrainerByRegistration(
                                            (current) => ({
                                              ...current,
                                              [registration.id]: value,
                                            }),
                                          )
                                        }
                                      >
                                        <SelectTrigger
                                          className="h-9 border-gray-200 bg-white text-xs"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <SelectValue placeholder="Assign Trainer" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {trainers.map((trainer) => (
                                            <SelectItem
                                              key={trainer.id}
                                              value={trainer.id}
                                            >
                                              {trainer.name}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>

                                      <Input
                                        value={selectedCourseNumber}
                                        onChange={(e) =>
                                          setCourseNumberByRegistration(
                                            (current) => ({
                                              ...current,
                                              [registration.id]: e.target.value,
                                            }),
                                          )
                                        }
                                        placeholder="Assigned Total Classes"
                                        className="h-9 border-gray-200 bg-white text-xs"
                                        onClick={(e) => e.stopPropagation()}
                                      />
                                    </div>

                                    <Button
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleCreateRegistration(
                                          registration,
                                        );
                                      }}
                                      disabled={
                                        creatingRegistrationId ===
                                          registration.id ||
                                        !selectedCenter ||
                                        !selectedCourse ||
                                        Boolean(registration.prn) ||
                                        studentExists
                                      }
                                      className="h-9 bg-red-800 text-xs text-white hover:bg-red-900"
                                    >
                                      {creatingRegistrationId ===
                                      registration.id ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                                      )}
                                      Create Registration
                                    </Button>

                                    {registrationConfirmation && (
                                      <p
                                        className={`text-[11px] leading-snug ${
                                          registrationConfirmation.startsWith(
                                            "Created",
                                          )
                                            ? "text-emerald-700"
                                            : "text-red-600"
                                        }`}
                                      >
                                        {registrationConfirmation}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-400">
                                    {registration.registrationType === "new"
                                      ? "Awaiting successful payment"
                                      : "Not applicable"}
                                  </span>
                                )}
                              </TableCell>

                              {/* Amount */}
                              <TableCell className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-emerald-700">
                                {registration.amount
                                  ? `₹${Number(registration.amount).toLocaleString("en-IN")}`
                                  : "—"}
                              </TableCell>

                              {/* Delete */}
                              <TableCell className="px-1 py-3 text-center  sticky right-0 z-10">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveRegistration(registration);
                                  }}
                                  disabled={
                                    removingRegistrationId ===
                                      registration.id ||
                                    (!registration.firestoreId &&
                                      !registration.paymentDocId &&
                                      !registration.orderId)
                                  }
                                  className="text-red-500 transition-colors hover:bg-red-100 hover:text-red-700"
                                >
                                  {removingRegistrationId ===
                                  registration.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </Button>
                              </TableCell>
                            </TableRow>

                            {/* Expanded detail row */}
                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <TableRow
                                  key={`${rowKey}-expand`}
                                  className="bg-slate-50 hover:bg-slate-50"
                                >
                                  <TableCell
                                    colSpan={8}
                                    className="p-0 border-b border-gray-200"
                                  >
                                    <motion.div
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: "auto", opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      transition={{
                                        duration: 0.2,
                                        ease: "easeInOut",
                                      }}
                                      className="overflow-hidden"
                                    >
                                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-6 gap-y-4 px-12 py-5 border-l-4 border-red-700">
                                        <Field
                                          label="School"
                                          value={registration.schoolName}
                                        />
                                        {registration.registrationType !==
                                          "competition" && (
                                          <Field
                                            label="Parent / Guardian"
                                            value={registration.parentName}
                                          />
                                        )}
                                        <Field
                                          label="Email"
                                          value={registration.email}
                                        />
                                        <Field
                                          label="Contact"
                                          value={registration.contact}
                                          mono
                                        />
                                        <Field
                                          label="Location"
                                          value={registration.location}
                                        />
                                        <Field
                                          label="Address"
                                          value={registration.address}
                                        />
                                        <Field
                                          label="Order ID"
                                          value={registration.orderId}
                                          mono
                                        />
                                        <Field
                                          label="Amount"
                                          value={
                                            registration.amount
                                              ? `₹${Number(registration.amount).toLocaleString("en-IN")}`
                                              : undefined
                                          }
                                          highlight
                                        />
                                        <Field
                                          label="Payment Type"
                                          value={registration.paymentType}
                                        />
                                        <Field
                                          label="Remark"
                                          value={registration.remark}
                                        />
                                        {registration.registrationType !==
                                          "competition" &&
                                          registration.extraDetails && (
                                          <Field
                                            label="Extra Details"
                                            value={registration.extraDetails}
                                          />
                                        )}
                                      </div>
                                    </motion.div>
                                  </TableCell>
                                </TableRow>
                              )}
                            </AnimatePresence>
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* ── Pagination ── */}
                <div className="flex flex-col gap-4 border-t border-gray-100 bg-gray-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center">
                    <span>
                      Showing {(currentPage - 1) * itemsPerPage + 1}–
                      {Math.min(
                        currentPage * itemsPerPage,
                        sortedRegistrations.length,
                      )}{" "}
                      of {sortedRegistrations.length}
                    </span>
                    <Select
                      value={String(itemsPerPage)}
                      onValueChange={(value) => {
                        setItemsPerPage(Number(value));
                        setCurrentPage(1);
                      }}
                    >
                      <SelectTrigger className="w-[140px] border-gray-200 bg-white text-sm text-gray-700">
                        <SelectValue placeholder="Rows per page" />
                      </SelectTrigger>
                      <SelectContent>
                        {PAGE_SIZE_OPTIONS.map((size) => (
                          <SelectItem key={size} value={String(size)}>
                            {size} per page
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                    >
                      First
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                      disabled={currentPage === 1}
                    >
                      Prev
                    </Button>
                    <span className="rounded-md bg-red-100 px-3 py-1 text-sm font-semibold text-red-800">
                      {currentPage} / {totalPages}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(p + 1, totalPages))
                      }
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                    >
                      Last
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
};

export default Page;
