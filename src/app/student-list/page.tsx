"use client";

import React, {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
} from "react";
import {
  getFirestore,
  collection,
  getDoc,
  getDocs,
  query,
  where,
  doc,
  updateDoc,
  arrayUnion,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { app, db } from "../../lib/firebase";
import {
  Search,
  Download,
  MoreHorizontal,
  UserPlus,
  XCircle,
  Eye,
  Trash2,
  RefreshCw,
  GraduationCap,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Users,
  Clock,
  UserCheck,
  BookPlus,
  History,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { MdAdd, MdClose } from "react-icons/md";
import { format } from "date-fns";
import toast from "react-hot-toast";
import courses from "../../../utils/courses";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import AssignPrnModal from "@/components/AssignPrnModal";
import { useAuth } from "@/lib/auth-context";
import { safeWriteStudentActivityLog } from "@/lib/student-activity-log";
import { showClassActivityToast } from "@/lib/student-activity-toast";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface Task {
  course: string;
  dateTime: string;
  status: string;
  task: string;
}
interface Course {
  name?: string;
  completed?: boolean;
  status?: string;
  classNumber?: string;
  level?: string;
  startDate?: string;
  trainerId?: string;
  trainerName?: string;
}
interface Student {
  id: string;
  PrnNumber: string;
  username: string;
  profileimage?: string;
  completedTasks: number;
  ongoingTasks: number;
  tasks: Task[];
  courses: Course[];
  classes?: string;
  createdAt?: string | null;
  createdBy?: string;
  createdByRole?: string;
  lastLogin?: string | null;
  role?: string;
  nextCourse?: string;
  trainerId?: string;
  trainerName?: string;
  remark?: string;
  remarkUpdatedAt?: string | null;
  followUpDate?: string | null;
  followUpStage?: "first" | "second" | "not_interested" | "joined" | null;
  followUpHistory?: Array<{
    stage: "first" | "second" | "not_interested" | "joined";
    date?: string | null;
  }>;
  status?: string;
}
interface Trainer {
  id: string;
  name?: string;
  email?: string;
  username?: string;
}
interface StudentData {
  PrnNumber: string;
  username: string;
  tasks?: Task[];
  remark?: string;
  remarkUpdatedAt?: string | null;
}

type ActivityStatus = "active" | "inactive" | "incomplete";
type FollowUpFilter = "" | "first" | "second" | "not_interested" | "joined";

interface StudentActivityEntry {
  id: string;
  actorName: string;
  actorProfileImage?: string;
  actorRole?: string | null;
  studentName: string;
  studentProfileImage?: string;
  prnNumber?: string | null;
  action: string;
  details: string;
  createdAt: Date | null;
}

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
const ONE_MONTH_MS = 30 * 24 * 60 * 60 * 1000;

const ACTIVITY_STATUS_CONFIG: Record<
  ActivityStatus,
  { label: string; cls: string }
> = {
  active: {
    label: "Active",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  inactive: {
    label: "Inactive",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  incomplete: {
    label: "Incomplete",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
};

function parseDateValue(value?: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeTrainerValue(value?: string | null) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normalizeCourseName(value?: string | null) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isCourseComplete(course: Course) {
  return (
    course.completed === true || course.status?.toLowerCase() === "complete"
  );
}

function getCourseDisplayLabel(course?: Course | null) {
  if (!course) return "";
  return `${course.name || "Untitled course"}${course.level ? ` L${course.level}` : ""}`;
}

function getLastCompletedCourse(student: Student, lastTask?: Task) {
  const studentCourses = (student.courses || []).filter(
    (course): course is Course => typeof course !== "string",
  );
  const completedCourses = studentCourses.filter(isCourseComplete);

  if (lastTask) {
    const lastTaskCourse = normalizeCourseName(lastTask.course);
    const matchingCompletedCourse = completedCourses.find(
      (course) => normalizeCourseName(course.name) === lastTaskCourse,
    );

    if (matchingCompletedCourse) return matchingCompletedCourse;
  }

  return completedCourses[completedCourses.length - 1] || null;
}

function getLastClassProgress(student: Student, lastTask?: Task) {
  if (!lastTask) return null;

  const lastTaskCourse = normalizeCourseName(lastTask.course);
  const matchingCourse = (student.courses || []).find(
    (course) => normalizeCourseName(course.name) === lastTaskCourse,
  );
  const completedForCourse = (student.tasks || []).filter(
    (task) =>
      task.status?.toLowerCase() === "complete" &&
      normalizeCourseName(task.course) === lastTaskCourse,
  ).length;

  return {
    completed: completedForCourse || student.completedTasks,
    total: matchingCourse?.classNumber || "",
  };
}

function getLatestClassDate(student: Student) {
  const taskDates = (student.tasks || [])
    .map((task) => parseDateValue(task.dateTime))
    .filter((date): date is Date => date !== null);

  if (taskDates.length > 0) {
    return new Date(Math.max(...taskDates.map((date) => date.getTime())));
  }
  return null;
}

function getActivityStatus(student: Student): ActivityStatus | null {
  if (getDerivedStatus(student) === "completed") return null;

  const latestClassDate = getLatestClassDate(student);
  if (!latestClassDate) return "active";

  const elapsed = Date.now() - latestClassDate.getTime();
  if (elapsed >= ONE_MONTH_MS) return "incomplete";
  if (elapsed >= TWO_WEEKS_MS) return "inactive";
  return "active";
}

function shouldUseFollowUp(student: Student) {
  const activityStatus = getActivityStatus(student);
  return (
    activityStatus === "inactive" ||
    activityStatus === "incomplete" ||
    getDerivedStatus(student) === "completed"
  );
}

function getRemarkActionLabel(student: Student) {
  if (!shouldUseFollowUp(student)) {
    return student.remark ? "Edit" : "Add Remark";
  }

  return student.remark ? "Continue Follow-up" : "Start Follow-up";
}

function getRemarkModalCopy(student: Student | null) {
  if (!student || !shouldUseFollowUp(student)) {
    return {
      title: "Remark",
      fieldLabel: "Remark",
      saveLabel: "Save Remark",
      placeholder: "Why absent or not joined new",
    };
  }

  return {
    title: "Follow-up",
    fieldLabel: "Follow-up Note",
    saveLabel: "Save Follow-up",
    placeholder:
      "Add follow-up note like: Follow up on Monday - parent requested callback",
  };
}

function getFollowUpDayLabel(value?: string | null) {
  const followUpDate = parseDateValue(value);
  if (!followUpDate) return null;
  return `Next Follow Up on ${format(followUpDate, "EEEE, dd MMM yyyy")}`;
}

function getFollowUpStageLabel(stage?: Student["followUpStage"]) {
  if (stage === "first") return "First follow-up";
  if (stage === "second") return "Second follow-up";
  if (stage === "not_interested") return "Not interested";
  if (stage === "joined") return "Joined";
  return null;
}

function getFollowUpDisplayLabel(student: Student) {
  const stageLabel = getFollowUpStageLabel(student.followUpStage);
  const dayLabel = getFollowUpDayLabel(student.followUpDate);

  if (stageLabel === "Not interested" || stageLabel === "Joined")
    return stageLabel;
  if (stageLabel && dayLabel) return `${stageLabel} - ${dayLabel}`;
  return stageLabel || dayLabel || null;
}

function getFollowUpHistoryLabels(student: Student) {
  const history = student.followUpHistory || [];

  return history
    .map((entry) => {
      const stageLabel = getFollowUpStageLabel(entry.stage);
      const dayLabel = getFollowUpDayLabel(entry.date);

      if (stageLabel === "Not interested" || stageLabel === "Joined")
        return stageLabel;
      if (stageLabel && dayLabel) return `${stageLabel} - ${dayLabel}`;
      return stageLabel || dayLabel || null;
    })
    .filter((label): label is string => Boolean(label));
}

// ─── DERIVED STATUS LOGIC ─────────────────────────────────────────────────────
type DerivedStatus = "active" | "pending_trainer" | "no_course" | "completed";

const STUDENT_AVATAR_COLORS = [
  "bg-[#9F0712]",
  "bg-slate-600",
  "bg-sky-700",
  "bg-teal-700",
  "bg-emerald-700",
  "bg-amber-700",
  "bg-indigo-700",
  "bg-rose-700",
] as const;

function getStudentInitials(name?: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) || [];
  if (parts.length === 0) return "?";

  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

function getStudentAvatarColor(studentId: string) {
  let hash = 2166136261;
  for (let index = 0; index < studentId.length; index += 1) {
    hash = Math.imul(hash ^ studentId.charCodeAt(index), 16777619);
  }
  return STUDENT_AVATAR_COLORS[(hash >>> 0) % STUDENT_AVATAR_COLORS.length];
}

function getDerivedStatus(student: Student): DerivedStatus {
  if (!student.courses || student.courses.length === 0) return "no_course";
  const ongoingCourses = student.courses.filter(
    (c) =>
      c.completed !== true &&
      (!c.status || c.status.toLowerCase() !== "complete"),
  );
  if (ongoingCourses.length === 0) return "completed";
  const hasUnassignedTrainer = ongoingCourses.some(
    (c) => !c.trainerName || c.trainerName.trim() === "",
  );
  if (hasUnassignedTrainer) return "pending_trainer";
  return "active";
}

function toCourseSlug(courseName?: string, level?: string) {
  if (typeof courseName !== "string" || !courseName) return "";

  let slug = courseName
    .toLowerCase()
    .replace(/ & /g, "-and-")
    .replace(/ \+ /g, "-plus-")
    .replace(/ /g, "-")
    .replace(/[^\w-]+/g, "");

  if (level) {
    let levelText = level;
    if (level === "1") levelText = "beginner";
    else if (level === "2") levelText = "intermediate";
    else if (level === "3") levelText = "advanced";
    else if (level === "4") levelText = "expert";

    slug += `-level-${levelText}`;
  }

  return slug;
}

function getStudentCourseDetailUrl(student: Student) {
  if (!student.PrnNumber) return null;

  const primaryCourse =
    (student.courses || []).find(
      (c) =>
        c.completed !== true &&
        (!c.status || c.status.toLowerCase() !== "complete"),
    ) || (student.courses || [])[0];

  if (!primaryCourse?.name) return `/${student.PrnNumber}`;

  const courseSlug = toCourseSlug(primaryCourse.name, primaryCourse.level);
  return courseSlug
    ? `/${student.PrnNumber}/${courseSlug}`
    : `/${student.PrnNumber}`;
}

function getTrainerDisplayName(trainer?: Trainer | null) {
  return (
    trainer?.name?.trim() ||
    trainer?.username?.trim() ||
    trainer?.email?.trim() ||
    ""
  );
}

// ─── STATUS BADGE ─────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<
  DerivedStatus,
  { label: string; cls: string; dot: string }
> = {
  active: {
    label: "Active",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  pending_trainer: {
    label: "Needs Trainer",
    cls: "bg-[#9F0712]/10 text-[#9F0712] border-[#9F0712]/20",
    dot: "bg-[#9F0712]",
  },
  no_course: {
    label: "Not Enrolled",
    cls: "bg-gray-100 text-gray-500 border-gray-200",
    dot: "bg-gray-400",
  },
  completed: {
    label: "Hold",
    cls: "bg-[#9F0712]/10 text-[#9F0712] border-[#9F0712]/20",
    dot: "bg-[#9F0712]",
  },
};

function StatusBadge({ status }: { status: DerivedStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium ${cfg.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

// ─── MODAL PRIMITIVES ─────────────────────────────────────────────────────────
const inputCls =
  "w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#9F0712]/20 focus:border-[#9F0712] transition-all placeholder-gray-400";
const labelCls =
  "block text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-1";

function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={`bg-white rounded-2xl shadow-2xl w-full ${width} overflow-hidden flex flex-col max-h-[90vh]`}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 flex-shrink-0">
              <div className="text-sm font-bold text-gray-900">{title}</div>
              <button
                onClick={onClose}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
              >
                <MdClose size={16} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-5 py-4">{children}</div>
            {footer && (
              <div className="flex justify-end gap-2 px-5 py-3 bg-gray-50 border-t border-gray-100 flex-shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function Btn({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  size = "md",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const base =
    "inline-flex items-center gap-1.5 font-semibold rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed";
  const sizes = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2 text-sm" };
  const variants = {
    primary: "bg-[#9F0712] text-white hover:bg-[#9F0712]/90",
    ghost: "bg-white text-gray-700 border border-gray-200 hover:bg-[#9F0712]/5",
    danger:
      "bg-[#9F0712]/10 text-[#9F0712] border border-[#9F0712]/20 hover:bg-[#9F0712]/15",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

// ─── PAGE SIZES ───────────────────────────────────────────────────────────────
const PAGE_SIZES = [20, 50, 100];
const STUDENT_LIST_FILTERS_KEY = "student-list-filters";
const STUDENT_LIST_COLUMN_VISIBILITY_STORAGE_KEY =
  "student-list-hidden-columns";
const ACTIVITY_PAGE_SIZE = 10;
const ACTIVITY_ACTOR_COLLECTIONS: Record<string, string> = {
  admin: "admins",
  trainer: "trainers",
  sales: "sales",
  marketing: "marketing",
  student: "students",
};
const STUDENT_LIST_OPTIONAL_COLUMNS = [
  { id: "course", label: "Course" },
  { id: "trainer", label: "Trainer" },
  { id: "lastClass", label: "Last Class" },
  { id: "remark", label: "Remark" },
] as const;

function getActivityInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

function isCloudinaryImage(imageUrl: string) {
  try {
    const imageUrlObject = new URL(imageUrl);
    return (
      imageUrlObject.hostname === "res.cloudinary.com" &&
      imageUrlObject.pathname.includes("/image/upload/")
    );
  } catch {
    return false;
  }
}

function cloudinaryAvatarLoader({
  src,
  width,
}: {
  src: string;
  width: number;
}) {
  const imageUrl = new URL(src);
  imageUrl.pathname = imageUrl.pathname.replace(
    "/image/upload/",
    `/image/upload/w_${width},h_${width},c_fill,f_auto,q_auto/`,
  );
  return imageUrl.toString();
}

function StudentActivityAvatar({
  name,
  imageUrl,
}: {
  name: string;
  imageUrl?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#9F0712] to-[#6F0710] text-xs font-bold text-white">
      {imageUrl && !imageFailed ? (
        <Image
          src={imageUrl}
          alt=""
          fill
          loader={
            isCloudinaryImage(imageUrl) ? cloudinaryAvatarLoader : undefined
          }
          loading="lazy"
          sizes="40px"
          className="object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        getActivityInitials(name)
      )}
    </span>
  );
}

function ActivityRoleBadge({ role }: { role: string }) {
  const normalizedRole = role.toLowerCase();
  const isAdmin = normalizedRole === "admin";
  const isTrainer = normalizedRole === "trainer";
  const RoleIcon = isAdmin ? ShieldCheck : isTrainer ? GraduationCap : Users;
  const roleClassName = isAdmin
    ? "border-[#9F0712]/20 bg-[#9F0712]/5 text-[#9F0712]"
    : isTrainer
      ? "border-sky-200 bg-sky-50 text-sky-700"
      : "border-gray-200 bg-gray-50 text-gray-600";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize ${roleClassName}`}
    >
      <RoleIcon className="h-3 w-3" aria-hidden="true" />
      {normalizedRole === "admin"
        ? "Admin"
        : normalizedRole === "trainer"
          ? "Trainer"
          : role}
    </span>
  );
}

// Reuse list data across route remounts and coalesce simultaneous requests.
// This cache is memory-only because student records are sensitive.
const STUDENT_CACHE_TTL_MS = 30_000;
const TRAINER_CACHE_TTL_MS = 5 * 60_000;
let studentListCache: { data: Student[]; cachedAt: number } | null = null;
let studentListRequest: Promise<Student[]> | null = null;
let trainerListCache: { data: Trainer[]; cachedAt: number } | null = null;
let trainerListRequest: Promise<Trainer[]> | null = null;

// ══════════════════════════════════════════════════════════════════════════════
const Page = () => {
  const { user, userRole, loading: authLoading } = useAuth();
  const router = useRouter();
  const canViewStudentList =
    !!user && (userRole === "admin" || userRole === "trainer");
  const canAssignTrainer = userRole === "admin";
  const canManageStudentActivity = userRole === "admin";

  // ── State ──────────────────────────────────────────────────────────────────
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [trainers, setTrainers] = useState<Trainer[]>([]);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [trainerFilter, setTrainerFilter] = useState("");
  const trainerFilterDefaultedForUserRef = useRef<string | null>(null);
  const [centerFilter, setCenterFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState<ActivityStatus | "">("");
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>("");
  const [nextFollowUpDateFilter, setNextFollowUpDateFilter] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [hiddenColumns, setHiddenColumns] = useState<Record<string, boolean>>(
    {},
  );
  const [hydratedColumnKey, setHydratedColumnKey] = useState<string | null>(
    null,
  );
  const columnsMenuRef = useRef<HTMLDetailsElement>(null);
  const columnVisibilityStorageKey = user?.uid
    ? `${STUDENT_LIST_COLUMN_VISIBILITY_STORAGE_KEY}:${user.uid}`
    : null;

  // Sort
  const [sortColumn, setSortColumn] = useState<
    "PrnNumber" | "username" | "completedTasks"
  >("PrnNumber");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [filtersRestored, setFiltersRestored] = useState(false);

  // Dropdown
  const [showDropdown, setShowDropdown] = useState<string | null>(null);
  const [hoveredPreviewStudentId, setHoveredPreviewStudentId] = useState<
    string | null
  >(null);
  const [previewCardPlacement, setPreviewCardPlacement] = useState<
    "top" | "bottom"
  >("bottom");
  const actionBtnRefs = useRef<{ [id: string]: HTMLButtonElement | null }>({});
  const skipNextFilterResetRef = useRef(true);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showNewCourseModal, setShowNewCourseModal] = useState(false);
  const [showEditCourseModal, setShowEditCourseModal] = useState(false);
  const [showAssignPrnModal, setShowAssignPrnModal] = useState(false);
  const [assignTrainerModalOpen, setAssignTrainerModalOpen] = useState(false);

  // Add Class form
  const [task, setTask] = useState("");
  const [dateTime, setDateTime] = useState(
    format(new Date(), "yyyy-MM-dd'T'HH:mm"),
  );
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [status, setStatus] = useState<"ongoing" | "complete">("complete");
  const [course, setCourse] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [remarkStudent, setRemarkStudent] = useState<Student | null>(null);
  const [remarkDraft, setRemarkDraft] = useState("");
  const [remarkModalOpen, setRemarkModalOpen] = useState(false);
  const [savingRemark, setSavingRemark] = useState(false);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activityEntries, setActivityEntries] = useState<StudentActivityEntry[]>(
    [],
  );
  const [activitySearch, setActivitySearch] = useState("");
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityHasMore, setActivityHasMore] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [selectedActivityIds, setSelectedActivityIds] = useState<Set<string>>(
    new Set(),
  );
  const [deletingActivity, setDeletingActivity] = useState(false);
  const activityCursor = useRef<QueryDocumentSnapshot<DocumentData> | null>(
    null,
  );
  const [followUpDetailStudent, setFollowUpDetailStudent] =
    useState<Student | null>(null);
  const [followUpDateDraft, setFollowUpDateDraft] = useState("");
  const [followUpStageDraft, setFollowUpStageDraft] = useState<
    "first" | "second" | "not_interested" | "joined"
  >("first");

  // Course forms
  const [courseStudent, setCourseStudent] = useState<Student | null>(null);
  const [newCourseFields, setNewCourseFields] = useState({
    name: "",
    classNumber: "",
    level: "1",
    status: "ongoing",
    completed: false,
    startDate: format(new Date(), "yyyy-MM-dd"),
  });
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editingCourseIndex, setEditingCourseIndex] = useState<number | null>(
    null,
  );
  const [editCourseFields, setEditCourseFields] = useState({
    name: "",
    classNumber: "",
    level: "1",
    status: "ongoing",
    completed: false,
    startDate: format(new Date(), "yyyy-MM-dd"),
  });

  // Trainer assignment
  const [selectedStudentForTrainer, setSelectedStudentForTrainer] =
    useState<Student | null>(null);
  const [selectedCourseForTrainer, setSelectedCourseForTrainer] =
    useState<Course | null>(null);
  const [selectedTrainer, setSelectedTrainer] = useState("");

  const selectedDateTime = dateTime ? new Date(dateTime) : undefined;
  const parsedDateTime =
    selectedDateTime && !Number.isNaN(selectedDateTime.getTime())
      ? selectedDateTime
      : undefined;
  const selectedTime = dateTime.slice(11, 16);
  const selectedDateLabel = parsedDateTime
    ? format(parsedDateTime, "dd MMM yyyy")
    : "Select date";

  const handleDateSelect = (selected?: Date) => {
    if (!selected) return;

    const baseDate = parsedDateTime ?? new Date();
    const nextDate = new Date(selected);

    nextDate.setHours(baseDate.getHours(), baseDate.getMinutes(), 0, 0);
    setDateTime(format(nextDate, "yyyy-MM-dd'T'HH:mm"));
    setDatePickerOpen(false);
  };

  const handleTimeChange = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return;

    const nextDate = parsedDateTime ? new Date(parsedDateTime) : new Date();
    nextDate.setHours(hours, minutes, 0, 0);
    setDateTime(format(nextDate, "yyyy-MM-dd'T'HH:mm"));
  };

  // ── Data functions (ALL PRESERVED) ──────────────────────────────────────────
  const fetchStudents = useCallback(async (forceRefresh = false) => {
    if (authLoading || !canViewStudentList) return;

    setLoading(true);
    try {
      const now = Date.now();
      let list = !forceRefresh && studentListCache &&
        now - studentListCache.cachedAt < STUDENT_CACHE_TTL_MS
        ? studentListCache.data
        : null;

      if (!list) {
        if (forceRefresh || !studentListRequest) {
          studentListRequest = (async () => {
            const db = getFirestore(app);
            const snap = await getDocs(collection(db, "students"));
            return snap.docs.map((studentDoc) => {
              const d = studentDoc.data();
              const tasks: Task[] = d.tasks || [];
              let completed = 0, ongoing = 0;
              tasks.forEach((t) => {
                const s = (t.status || "").toLowerCase();
                if (s === "complete") completed++;
                else if (s === "ongoing") ongoing++;
              });
              return {
                id: studentDoc.id,
                PrnNumber: d.PrnNumber || "",
                username: d.name || d.fullName || d.username,
                profileimage: d.profileimage || d.imageUrl || d.imageUrls?.[0] || undefined,
                completedTasks: completed,
                ongoingTasks: ongoing,
                tasks,
                courses: d.courses || [],
                classes: d.classes,
                createdAt: d.createdAt || null,
                createdBy: d.createdBy,
                createdByRole: d.createdByRole,
                lastLogin: d.lastLogin || null,
                role: d.role,
                nextCourse: d.nextCourse,
                trainerId: d.trainerId,
                trainerName: d.trainerName,
                remark: d.remark || "",
                remarkUpdatedAt: d.remarkUpdatedAt || null,
                followUpDate: d.followUpDate || null,
                followUpStage: d.followUpStage || null,
                followUpHistory: d.followUpHistory || [],
                status: d.status || "active",
              } as Student;
            });
          })();
        }
        try {
          list = await studentListRequest;
          studentListCache = { data: list, cachedAt: Date.now() };
        } finally {
          studentListRequest = null;
        }
      }
      if (list) setStudents(list);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authLoading, canViewStudentList]);

  const fetchTrainers = useCallback(async (forceRefresh = false) => {
    if (authLoading || !canViewStudentList) return;

    try {
      let list = !forceRefresh && trainerListCache &&
        Date.now() - trainerListCache.cachedAt < TRAINER_CACHE_TTL_MS
        ? trainerListCache.data
        : null;
      if (!list) {
        if (forceRefresh || !trainerListRequest) {
          trainerListRequest = (async () => {
            const db = getFirestore(app);
            const snap = await getDocs(collection(db, "trainers"));
            return snap.docs.map((trainerDoc) => {
              const d = trainerDoc.data();
              return {
                id: trainerDoc.id,
                name: d.name || d.fullName || d.displayName || d.username || "",
                email: d.email || "",
                username: d.username || "",
              };
            });
          })();
        }
        try {
          list = await trainerListRequest;
          trainerListCache = { data: list, cachedAt: Date.now() };
        } finally {
          trainerListRequest = null;
        }
      }
      if (list) setTrainers(list);
    } catch (e) {
      console.error(e);
    }
  }, [authLoading, canViewStudentList]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedFilters = window.sessionStorage.getItem(
      STUDENT_LIST_FILTERS_KEY,
    );
    try {
      const parsed = (savedFilters ? JSON.parse(savedFilters) : {}) as {
        searchTerm?: string;
        trainerFilter?: string;
        centerFilter?: string;
        activityFilter?: ActivityStatus | "";
        followUpFilter?: FollowUpFilter;
        nextFollowUpDateFilter?: string;
        activeTab?: string;
        page?: number;
        pageSize?: number;
      };

      const params = new URLSearchParams(window.location.search);
      const filterQueryKeys = [
        "search",
        "center",
        "trainer",
        "status",
        "followUp",
        "date",
        "dateFrom",
        "dateTo",
      ];
      const hasUrlFilters = filterQueryKeys.some((key) => params.has(key));
      const queryOrSaved = (key: string, savedValue?: string) =>
        hasUrlFilters ? params.get(key) || "" : savedValue || "";
      const status = queryOrSaved("status", parsed.activityFilter);
      const followUp = queryOrSaved("followUp", parsed.followUpFilter);
      const followUpDate = hasUrlFilters
        ? params.has("date")
          ? params.get("date") || ""
          : params.get("dateFrom") || params.get("dateTo") || ""
        : parsed.nextFollowUpDateFilter || "";

      setSearchTerm(queryOrSaved("search", parsed.searchTerm));
      setTrainerFilter(queryOrSaved("trainer", parsed.trainerFilter));
      setCenterFilter(queryOrSaved("center", parsed.centerFilter));
      setActivityFilter(
        status === "active" ||
          status === "inactive" ||
          status === "incomplete"
          ? status
          : "",
      );
      setFollowUpFilter(
        followUp === "first" ||
          followUp === "second" ||
          followUp === "not_interested" ||
          followUp === "joined"
          ? followUp
          : "",
      );
      setNextFollowUpDateFilter(followUpDate);
      setActiveTab(parsed.activeTab || "all");
      setPage(parsed.page || 1);
      setPageSize(parsed.pageSize || 20);
    } catch (error) {
      console.error("Failed to restore student list filters:", error);
    } finally {
      setFiltersRestored(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearchTerm(searchTerm),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const handleSlashShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)))
      ) {
        return;
      }

      event.preventDefault();
      searchInputRef.current?.focus();
    };

    document.addEventListener("keydown", handleSlashShortcut);
    return () => document.removeEventListener("keydown", handleSlashShortcut);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!canViewStudentList) {
      setStudents([]);
      setTrainers([]);
      setLoading(false);
      return;
    }
    fetchStudents();
    fetchTrainers();
  }, [authLoading, canViewStudentList, fetchStudents, fetchTrainers]);

  useEffect(() => {
    if (!columnVisibilityStorageKey) {
      setHiddenColumns({});
      setHydratedColumnKey(null);
      return;
    }

    setHydratedColumnKey(null);
    try {
      const saved = window.localStorage.getItem(columnVisibilityStorageKey);
      const parsed: unknown = saved ? JSON.parse(saved) : {};
      const restored: Record<string, boolean> = {};

      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const savedColumns = parsed as Record<string, unknown>;
        for (const { id } of STUDENT_LIST_OPTIONAL_COLUMNS) {
          if (savedColumns[id] === true) restored[id] = true;
        }
      }

      setHiddenColumns(restored);
    } catch (error) {
      console.error("Failed to restore student list column choices:", error);
      setHiddenColumns({});
    } finally {
      setHydratedColumnKey(columnVisibilityStorageKey);
    }
  }, [columnVisibilityStorageKey]);

  useEffect(() => {
    if (
      !columnVisibilityStorageKey ||
      hydratedColumnKey !== columnVisibilityStorageKey
    ) {
      return;
    }

    try {
      window.localStorage.setItem(
        columnVisibilityStorageKey,
        JSON.stringify(hiddenColumns),
      );
    } catch (error) {
      console.error("Failed to save student list column choices:", error);
    }
  }, [columnVisibilityStorageKey, hiddenColumns, hydratedColumnKey]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".dropdown-trigger") && !t.closest(".dropdown-menu"))
        setShowDropdown(null);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!filtersRestored) return;

    window.sessionStorage.setItem(
      STUDENT_LIST_FILTERS_KEY,
      JSON.stringify({
        searchTerm,
        trainerFilter,
        centerFilter,
        activityFilter,
        followUpFilter,
        nextFollowUpDateFilter,
        activeTab,
        page,
        pageSize,
      }),
    );
  }, [
    searchTerm,
    trainerFilter,
    centerFilter,
    activityFilter,
    followUpFilter,
    nextFollowUpDateFilter,
    activeTab,
    page,
    pageSize,
    filtersRestored,
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !filtersRestored) return;

    const url = new URL(window.location.href);
    const filters = {
      search: searchTerm.trim(),
      center: centerFilter,
      trainer: trainerFilter,
      status: activityFilter,
      followUp: followUpFilter,
      date: nextFollowUpDateFilter,
    };

    url.searchParams.delete("dateFrom");
    url.searchParams.delete("dateTo");
    Object.entries(filters).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    });

    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [
    searchTerm,
    centerFilter,
    trainerFilter,
    activityFilter,
    followUpFilter,
    nextFollowUpDateFilter,
    filtersRestored,
  ]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    if (!filtersRestored) return;
    if (skipNextFilterResetRef.current) {
      skipNextFilterResetRef.current = false;
      return;
    }

    setPage(1);
  }, [
    searchTerm,
    trainerFilter,
    centerFilter,
    activityFilter,
    followUpFilter,
    nextFollowUpDateFilter,
    activeTab,
    sortColumn,
    sortDirection,
    filtersRestored,
  ]);

  // ── Filtering + sorting (PRESERVED logic, extended) ───────────────────────
  const trainerFilterOptions = useMemo(() => {
    const options = new Map<
      string,
      { label: string; normalizedLabel: string; trainerId?: string }
    >();

    trainers.forEach((trainer) => {
      const label = getTrainerDisplayName(trainer);
      if (!trainer.id || !label) return;

      options.set(`id:${trainer.id}`, {
        label,
        normalizedLabel: normalizeTrainerValue(label),
        trainerId: trainer.id,
      });
    });

    students.forEach((student) => {
      student.courses.forEach((course) => {
        if (
          typeof course === "string" ||
          course.completed === true ||
          (course.status && course.status.toLowerCase() === "complete")
        ) {
          return;
        }

        const trainerId = String(course.trainerId || "").trim();
        const trainerName = String(course.trainerName || "").trim();
        const normalizedTrainerName = normalizeTrainerValue(trainerName);

        if (trainerId) {
          const optionKey = `id:${trainerId}`;
          const existing = options.get(optionKey);

          if (!existing) {
            options.set(optionKey, {
              label: trainerName || trainerId,
              normalizedLabel: normalizeTrainerValue(trainerName || trainerId),
              trainerId,
            });
          } else if (!existing.label && trainerName) {
            options.set(optionKey, {
              ...existing,
              label: trainerName,
              normalizedLabel: normalizedTrainerName,
            });
          }

          return;
        }

        if (!normalizedTrainerName) return;

        const optionKey = `name:${normalizedTrainerName}`;
        if (!options.has(optionKey)) {
          options.set(optionKey, {
            label: trainerName,
            normalizedLabel: normalizedTrainerName,
          });
        }
      });
    });

    return Array.from(options.entries())
      .map(([value, option]) => ({ value, ...option }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [students, trainers]);

  useEffect(() => {
    if (
      !filtersRestored ||
      userRole !== "trainer" ||
      !user?.uid ||
      trainerFilterDefaultedForUserRef.current === user.uid
    ) {
      return;
    }

    const ownTrainerOption = trainerFilterOptions.find(
      (option) => option.trainerId === user.uid,
    );
    if (!ownTrainerOption) return;

    trainerFilterDefaultedForUserRef.current = user.uid;
    setTrainerFilter(ownTrainerOption.value);
  }, [filtersRestored, trainerFilterOptions, user?.uid, userRole]);

  useEffect(() => {
    if (userRole === "trainer") return;
    if (
      !trainerFilter ||
      trainerFilter === "None Assigned" ||
      trainerFilter.startsWith("id:") ||
      trainerFilter.startsWith("name:")
    ) {
      return;
    }

    const normalizedTrainerFilter = normalizeTrainerValue(trainerFilter);
    const matchingOption = trainerFilterOptions.find(
      (option) => option.normalizedLabel === normalizedTrainerFilter,
    );

    if (matchingOption) {
      setTrainerFilter(matchingOption.value);
    }
  }, [trainerFilter, trainerFilterOptions, userRole]);

  const filteredStudents = useMemo(() => {
    const selectedTrainerOption = trainerFilterOptions.find(
      (option) => option.value === trainerFilter,
    );
    const selectedTrainerId = selectedTrainerOption?.trainerId || "";
    const selectedTrainerLabel = selectedTrainerOption?.normalizedLabel || "";

    return students
      .filter((s) => s.status !== "pending")
      .filter((s) => {
        if (activeTab === "ongoing")
          return (
            s.courses.length > 0 &&
            s.courses.some(
              (c) =>
                c.completed !== true &&
                (!c.status || c.status.toLowerCase() !== "complete"),
            )
          );
        if (activeTab === "hold")
          return (
            s.courses.length > 0 &&
            s.courses.every(
              (c) =>
                c.completed === true ||
                (c.status && c.status.toLowerCase() === "complete"),
            )
          );
        if (activeTab === "no_course") return s.courses.length === 0;
        return true;
      })
      .filter((s) => {
        if (!debouncedSearchTerm) return true;
        const t = debouncedSearchTerm.toLowerCase();
        return (
          s.username?.toLowerCase().includes(t) ||
          s.PrnNumber?.toLowerCase().includes(t) ||
          s.completedTasks.toString().includes(t)
        );
      })
      .filter((s) => {
        if (!trainerFilter) return true;
        if (trainerFilter === "None Assigned")
          return s.courses.some(
            (c) =>
              typeof c !== "string" &&
              !String(c.trainerId || "").trim() &&
              (!c.trainerName || c.trainerName.trim() === "") &&
              c.completed !== true &&
              (!c.status || c.status.toLowerCase() !== "complete"),
          );
        return s.courses.some((c) => {
          if (
            typeof c === "string" ||
            c.completed === true ||
            (c.status && c.status.toLowerCase() === "complete")
          ) {
            return false;
          }

          const courseTrainerId = String(c.trainerId || "").trim();
          const courseTrainerName = normalizeTrainerValue(c.trainerName);

          if (trainerFilter.startsWith("id:")) {
            if (selectedTrainerId && courseTrainerId === selectedTrainerId) {
              return true;
            }

            return Boolean(
              selectedTrainerLabel &&
                courseTrainerName &&
                courseTrainerName === selectedTrainerLabel,
            );
          }

          if (trainerFilter.startsWith("name:")) {
            return courseTrainerName === selectedTrainerLabel;
          }

          return c.trainerName === trainerFilter;
        });
      })
      .filter((s) => {
        if (!centerFilter) return true;
        if (centerFilter === "Kalyani Nagar")
          return s.PrnNumber.startsWith("CRAKN");
        if (centerFilter === "Viman Nagar")
          return s.PrnNumber.startsWith("CRAVN");
        if (centerFilter === "Magarpatta")
          return s.PrnNumber.startsWith("CRAMG");
        if (centerFilter === "Kharadi") return s.PrnNumber.startsWith("CRAKH");
        return true;
      })
      .filter((s) => {
        if (!activityFilter) return true;
        return getActivityStatus(s) === activityFilter;
      })
      .filter((s) => {
        if (!followUpFilter) return true;
        return s.followUpStage === followUpFilter;
      })
      .filter((s) => {
        if (!nextFollowUpDateFilter) return true;
        if (!s.followUpDate) return false;

        const followUpDate = parseDateValue(s.followUpDate);
        if (!followUpDate) return false;

        return (
          format(followUpDate, "yyyy-MM-dd") === nextFollowUpDateFilter
        );
      })
      .sort((a, b) => {
        if (activeTab === "ongoing") {
          const latest = (s: Student) =>
            s.tasks.length === 0
              ? 0
              : Math.max(...s.tasks.map((t) => new Date(t.dateTime).getTime()));
          return latest(b) - latest(a);
        }
        if (sortColumn === "completedTasks")
          return sortDirection === "asc"
            ? a.completedTasks - b.completedTasks
            : b.completedTasks - a.completedTasks;
        if (sortColumn === "PrnNumber") {
          const c = a.PrnNumber.localeCompare(b.PrnNumber, undefined, {
            numeric: true,
          });
          return sortDirection === "asc" ? c : -c;
        }
        const va = a[sortColumn]?.toLowerCase?.() ?? "";
        const vb = b[sortColumn]?.toLowerCase?.() ?? "";
        return sortDirection === "asc" ? (va > vb ? 1 : -1) : va < vb ? 1 : -1;
      });
  }, [
    students,
    activeTab,
    debouncedSearchTerm,
    trainerFilter,
    trainerFilterOptions,
    centerFilter,
    activityFilter,
    followUpFilter,
    nextFollowUpDateFilter,
    sortColumn,
    sortDirection,
  ]);

  // ── Pagination ─────────────────────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const paginatedStudents = useMemo(
    () => filteredStudents.slice((page - 1) * pageSize, page * pageSize),
    [filteredStudents, page, pageSize],
  );
  const activeFilterChips: Array<{
    key: string;
    label: string;
    clear: () => void;
  }> = [];
  if (searchTerm.trim()) {
    activeFilterChips.push({
      key: "search",
      label: `Search: ${searchTerm.trim()}`,
      clear: () => setSearchTerm(""),
    });
  }
  if (centerFilter) {
    activeFilterChips.push({
      key: "center",
      label: `Center: ${centerFilter}`,
      clear: () => setCenterFilter(""),
    });
  }
  if (trainerFilter) {
    activeFilterChips.push({
      key: "trainer",
      label: `Trainer: ${
        trainerFilterOptions.find((option) => option.value === trainerFilter)
          ?.label || trainerFilter
      }`,
      clear: () => setTrainerFilter(""),
    });
  }
  if (activityFilter) {
    activeFilterChips.push({
      key: "status",
      label: `Status: ${ACTIVITY_STATUS_CONFIG[activityFilter].label}`,
      clear: () => setActivityFilter(""),
    });
  }
  if (followUpFilter) {
    const followUpLabels: Record<Exclude<FollowUpFilter, "">, string> = {
      first: "First follow-up",
      second: "Second follow-up",
      not_interested: "Not interested",
      joined: "Joined",
    };
    activeFilterChips.push({
      key: "followUp",
      label: `Follow-up: ${followUpLabels[followUpFilter]}`,
      clear: () => setFollowUpFilter(""),
    });
  }
  if (nextFollowUpDateFilter) {
    activeFilterChips.push({
      key: "followUpDate",
      label: `Follow-up date: ${nextFollowUpDateFilter}`,
      clear: () => setNextFollowUpDateFilter(""),
    });
  }
  const clearAllFilters = () => {
    setSearchTerm("");
    setCenterFilter("");
    setTrainerFilter("");
    setActivityFilter("");
    setFollowUpFilter("");
    setNextFollowUpDateFilter("");
  };

  // ── Sort helper ────────────────────────────────────────────────────────────
  const handleSort = (col: "PrnNumber" | "username" | "completedTasks") => {
    if (sortColumn === col)
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortColumn(col);
      setSortDirection("asc");
    }
  };
  const SortIcon = ({
    col,
  }: {
    col: "PrnNumber" | "username" | "completedTasks";
  }) =>
    sortColumn === col ? (
      sortDirection === "asc" ? (
        <ChevronUp className="h-3 w-3" />
      ) : (
        <ChevronDown className="h-3 w-3" />
      )
    ) : (
      <ChevronDown className="h-3 w-3 opacity-30" />
    );

  const loadStudentActivity = async (loadMore = false) => {
    if (activityLoading) return;
    setActivityLoading(true);
    setActivityError("");

    try {
      const activityQuery = loadMore && activityCursor.current
        ? query(
            collection(db, "studentActivityLogs"),
            orderBy("createdAt", "desc"),
            startAfter(activityCursor.current),
            limit(ACTIVITY_PAGE_SIZE),
          )
        : query(
            collection(db, "studentActivityLogs"),
            orderBy("createdAt", "desc"),
            limit(ACTIVITY_PAGE_SIZE),
          );
      const snapshot = await getDocs(activityQuery);
      const studentsById = new Map(
        students.map((student): [string, Student] => [student.id, student]),
      );
      const actorProfileRefs = new Map<
        string,
        { collectionName: string; uid: string }
      >();
      snapshot.docs.forEach((activityDoc) => {
        const data = activityDoc.data();
        const actorUid =
          typeof data.actorUid === "string" ? data.actorUid : "";
        const role =
          typeof data.actorRole === "string"
            ? data.actorRole.toLowerCase()
            : "";
        const collectionName = ACTIVITY_ACTOR_COLLECTIONS[role];
        if (
          actorUid &&
          collectionName &&
          typeof data.actorProfileImage !== "string"
        ) {
          actorProfileRefs.set(`${collectionName}/${actorUid}`, {
            collectionName,
            uid: actorUid,
          });
        }
      });
      const actorProfileRefEntries = [...actorProfileRefs.entries()];
      const actorProfileImages = new Map<string, string>();
      const actorProfileResults = await Promise.allSettled(
        actorProfileRefEntries.map(async ([key, profileRef]) => {
          const actorSnapshot = await getDoc(
            doc(db, profileRef.collectionName, profileRef.uid),
          );
          const actorData = actorSnapshot.data();
          const image =
            actorData?.profileimage ||
            actorData?.profileImage ||
            actorData?.imageUrl ||
            actorData?.imageUrls?.[0] ||
            "";
          return { key, image: typeof image === "string" ? image : "" };
        }),
      );
      actorProfileResults.forEach((result, index) => {
        if (result.status === "fulfilled") {
          if (result.value.image) {
            actorProfileImages.set(result.value.key, result.value.image);
          }
        } else {
          console.error(
            `Failed to load activity actor profile ${actorProfileRefEntries[index][1].uid}:`,
            result.reason,
          );
        }
      });
      const entries = snapshot.docs.map((entry) => {
        const data = entry.data();
        const studentId =
          typeof data.studentId === "string" ? data.studentId : "";
        const actorUid =
          typeof data.actorUid === "string" ? data.actorUid : "";
        const actorRole =
          typeof data.actorRole === "string" ? data.actorRole.toLowerCase() : "";
        const actorCollection = ACTIVITY_ACTOR_COLLECTIONS[actorRole];
        const actorProfileKey =
          actorCollection && actorUid
            ? `${actorCollection}/${actorUid}`
            : "";
        const student = studentsById.get(studentId);
        const loggedStudentName =
          typeof data.studentName === "string" ? data.studentName.trim() : "";
        const studentName =
          loggedStudentName && loggedStudentName.toLowerCase() !== "unknown student"
            ? loggedStudentName
            : student?.username?.trim() || "Unknown student";
        const createdAtValue = data.createdAt;
        const createdAt =
          createdAtValue && typeof createdAtValue.toDate === "function"
            ? createdAtValue.toDate()
            : null;

        return {
          id: entry.id,
          actorName: data.actorName || "Unknown user",
          actorProfileImage:
            data.actorProfileImage ||
            (actorProfileKey ? actorProfileImages.get(actorProfileKey) : ""),
          actorRole: data.actorRole || null,
          studentName,
          studentProfileImage: student?.profileimage,
          prnNumber: data.prnNumber || null,
          action: data.action || "Student updated",
          details: data.details || "",
          createdAt,
        } satisfies StudentActivityEntry;
      });

      activityCursor.current =
        snapshot.docs[snapshot.docs.length - 1] || null;
      setActivityEntries((previous) =>
        loadMore ? [...previous, ...entries] : entries,
      );
      setActivityHasMore(snapshot.docs.length === ACTIVITY_PAGE_SIZE);
    } catch (error) {
      console.error("Failed to load student activity:", error);
      setActivityError("Could not load activity history. Please try again.");
    } finally {
      setActivityLoading(false);
    }
  };

  const recordStudentActivity = async (
    event: Omit<
      Parameters<typeof safeWriteStudentActivityLog>[0],
      "actorUid" | "actorName" | "actorEmail" | "actorRole"
    >,
  ): Promise<boolean> => {
    const saved = await safeWriteStudentActivityLog({
      ...event,
      actorUid: user?.uid || null,
      actorName:
        user?.displayName || user?.email || user?.uid || "Unknown user",
      actorProfileImage: user?.photoURL || null,
      actorEmail: user?.email || null,
      actorRole: userRole,
    });

    if (!saved) {
      toast.error("Student change saved, but activity could not be recorded.");
      return false;
    }

    if (activityModalOpen) {
      activityCursor.current = null;
      void loadStudentActivity();
    }
    return true;
  };

  const deleteStudentActivityEntries = async (activityIds: string[]) => {
    if (!canManageStudentActivity || deletingActivity || activityLoading) return;

    const ids = [...new Set(activityIds)];
    if (ids.length === 0) return;

    const confirmationMessage =
      ids.length === 1
        ? "Delete this student activity update? This cannot be undone."
        : `Delete these ${ids.length} student activity updates? This cannot be undone.`;
    if (!window.confirm(confirmationMessage)) return;

    setDeletingActivity(true);
    try {
      for (let index = 0; index < ids.length; index += 500) {
        const batch = writeBatch(db);
        ids
          .slice(index, index + 500)
          .forEach((id) =>
            batch.delete(doc(db, "studentActivityLogs", id)),
          );
        await batch.commit();
      }

      toast.success(
        ids.length === 1
          ? "Student activity update deleted."
          : `${ids.length} student activity updates deleted.`,
      );
    } catch (error) {
      console.error("Failed to delete student activity:", error);
      toast.error(
        "Could not delete all selected activity updates. The list has been refreshed.",
      );
    } finally {
      setSelectedActivityIds(new Set());
      activityCursor.current = null;
      await loadStudentActivity();
      setDeletingActivity(false);
    }
  };

  // ── ALL data mutation functions PRESERVED ──────────────────────────────────
  const handleAssignTrainerToCourse = async () => {
    if (
      !selectedStudentForTrainer ||
      !selectedCourseForTrainer ||
      !selectedTrainer
    ) {
      toast.error("Please select all fields");
      return;
    }
    try {
      const db = getFirestore(app);
      const updatedCourses = selectedStudentForTrainer.courses.map((c) => {
        if (
          (c.name || "") === (selectedCourseForTrainer.name || "") &&
          (c.level || "") === (selectedCourseForTrainer.level || "")
        ) {
          const trainer = trainers.find((t) => t.id === selectedTrainer);
          return {
            ...c,
            trainerId: selectedTrainer,
            trainerName:
              trainer?.name || trainer?.username || trainer?.email || "",
          };
        }
        return c;
      });
      await updateDoc(doc(db, "students", selectedStudentForTrainer.id), {
        courses: updatedCourses,
      });
      recordStudentActivity({
        studentId: selectedStudentForTrainer.id,
        studentName: selectedStudentForTrainer.username,
        prnNumber: selectedStudentForTrainer.PrnNumber,
        action: "Trainer assigned",
        details: `${selectedCourseForTrainer.name || "Course"} (level ${
          selectedCourseForTrainer.level || "—"
        }) assigned to ${
          trainers.find((trainer) => trainer.id === selectedTrainer)?.name ||
          trainers.find((trainer) => trainer.id === selectedTrainer)?.username ||
          trainers.find((trainer) => trainer.id === selectedTrainer)?.email ||
          "selected trainer"
        }.`,
      });
      setStudents((prev) =>
        prev.map((s) =>
          s.id === selectedStudentForTrainer.id
            ? { ...s, courses: updatedCourses }
            : s,
        ),
      );
      toast.success("Trainer assigned!");
      setAssignTrainerModalOpen(false);
      setSelectedStudentForTrainer(null);
      setSelectedCourseForTrainer(null);
      setSelectedTrainer("");
    } catch (e) {
      toast.error("Failed to assign trainer");
    }
  };

  const handleExport = async () => {
    const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
      import("exceljs"),
      import("file-saver"),
    ]);
    const isOngoing = (s: Student) =>
      s.courses.length > 0 &&
      s.courses.some(
        (c) =>
          c.completed !== true &&
          (!c.status || c.status.toLowerCase() !== "complete"),
      );
    const isHold = (s: Student) =>
      s.courses.length > 0 &&
      s.courses.every(
        (c) =>
          c.completed === true ||
          (c.status && c.status.toLowerCase() === "complete"),
      );
    const base = filteredStudents;
    const headers = [
      "PRN Number",
      "Student Name",
      "Course",
      "Level",
      "Class Number",
      "Course Status",
      "Course Completed",
      "Assigned Classes",
      "Completed Classes",
      "Ongoing Classes",
      "Completed Classes List",
      "Remark",
      "Remark Updated At",
    ];
    const buildRows = (list: Student[]) =>
      list.flatMap((s) =>
        (s.courses?.length
          ? s.courses
          : [
              {
                name: "",
                level: "",
                classNumber: "",
                status: "",
                completed: "",
              },
            ]
        ).map((c) => {
          const courseName = typeof c === "string" ? c : c?.name || "";
          const courseTasks = (s.tasks || []).filter(
            (t) =>
              normalizeCourseName(t.course) === normalizeCourseName(courseName),
          );

          return {
            "PRN Number": s.PrnNumber,
            "Student Name": s.username,
            Course: courseName,
            Level: typeof c === "string" ? "" : c?.level || "",
            "Class Number": typeof c === "string" ? "" : c?.classNumber || "",
            "Course Status": typeof c === "string" ? "" : c?.status || "",
            "Course Completed":
              typeof c === "string" || !courseName
                ? ""
                : c?.completed
                  ? "Yes"
                  : "No",
            "Assigned Classes": courseTasks.map((t) => t.task).join(", "),
            "Completed Classes": courseTasks.filter(
              (t) => t.status?.toLowerCase() === "complete",
            ).length,
            "Ongoing Classes": courseTasks.filter(
              (t) => t.status?.toLowerCase() === "ongoing",
            ).length,
            "Completed Classes List": courseTasks
              .filter((t) => t.status?.toLowerCase() === "complete")
              .map((t) => t.task)
              .join(", "),
            Remark: s.remark || "",
            "Remark Updated At": s.remarkUpdatedAt
              ? format(new Date(s.remarkUpdatedAt), "dd MMM yyyy hh:mm a")
              : "",
          } as Record<string, string | number>;
        }),
      );
    const wb = new ExcelJS.Workbook();
    const addSheet = (name: string, data: Student[]) => {
      const ws = wb.addWorksheet(name);
      ws.addRow(headers);
      buildRows(data).forEach((r) => ws.addRow(headers.map((h) => r[h] ?? "")));
      ws.getRow(1).eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF7F1D1D" },
        };
        cell.font = { color: { argb: "FFFFFFFF" }, bold: true };
        cell.alignment = { vertical: "middle", horizontal: "center" };
      });
      ws.columns.forEach((col) => {
        col.width = 22;
      });
    };
    addSheet("All", base);
    addSheet("Ongoing", base.filter(isOngoing));
    addSheet("Hold", base.filter(isHold));
    saveAs(new Blob([await wb.xlsx.writeBuffer()]), "students.xlsx");
  };

  const resetForm = () => {
    setTask("");
    setDateTime(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setStatus("complete");
    setCourse("");
    setSelectedStudent(null);
  };

  const handleAddClass = (student: Student) => {
    if (!student.PrnNumber) {
      toast.error("Contact admin for PRN");
      return;
    }
    setSelectedStudent(student);
    const last = student.tasks
      .filter((t) => t.status.toLowerCase() === "complete")
      .sort(
        (a, b) =>
          new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime(),
      )[0];
    if (last) setCourse(last.course);
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    const taskLines = task
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (taskLines.length === 0) {
      toast.error("Task cannot be empty");
      return;
    }
    if (!dateTime) {
      toast.error("Date and time required");
      return;
    }
    if (!course) {
      toast.error("Course required");
      return;
    }
    if (!selectedStudent) {
      toast.error("No student selected");
      return;
    }

    const newTasks = [] as Array<{
      task: string;
      dateTime: string;
      status: "ongoing" | "complete";
      course: string;
    }>;

    for (let index = 0; index < taskLines.length; index += 1) {
      const line = taskLines[index];
      const separatorIndex = line.indexOf("|");
      const taskText =
        separatorIndex >= 0 ? line.slice(0, separatorIndex).trim() : line;
      const rawDate =
        separatorIndex >= 0 ? line.slice(separatorIndex + 1).trim() : "";

      if (!taskText) {
        toast.error(`Task description required on line ${index + 1}`);
        return;
      }

      let lineDateTime = dateTime;
      if (rawDate) {
        const normalizedDate = rawDate.replace(" ", "T");
        const parsed = new Date(normalizedDate);
        if (Number.isNaN(parsed.getTime())) {
          toast.error(`Invalid date/time on line ${index + 1}`);
          return;
        }
        lineDateTime = format(parsed, "yyyy-MM-dd'T'HH:mm");
      }

      newTasks.push({ task: taskText, dateTime: lineDateTime, status, course });
    }

    try {
      const db = getFirestore(app);
      const q = query(
        collection(db, "students"),
        where("PrnNumber", "==", selectedStudent.PrnNumber),
      );
      const snap = await getDocs(q);
      // console.log(snap);

      if (!snap.empty) {
        const ref = doc(db, "students", snap.docs[0].id);
        const d = snap.docs[0].data() as StudentData;
        await updateDoc(ref, {
          tasks: [...(d.tasks || []), ...newTasks],
        });
        const notificationMessage =
          newTasks.length === 1
            ? `Class "${newTasks[0].task}" for ${course} added for ${selectedStudent.username}`
            : `${newTasks.length} classes added for ${selectedStudent.username}`;
        const activitySaved = await recordStudentActivity({
          studentId: ref.id,
          studentName: selectedStudent.username,
          prnNumber: selectedStudent.PrnNumber,
          action: newTasks.length === 1 ? "Class added" : "Classes added",
          details:
            newTasks.length === 1
              ? `Class "${newTasks[0].task}" added to ${course}.`
              : `${newTasks.map((item) => `"${item.task}"`).join(", ")} added to ${course}.`,
          notificationMessage,
        });
        if (!activitySaved) {
          showClassActivityToast(
            notificationMessage,
            user?.displayName || user?.email || user?.uid || "Unknown user",
          );
        }
        setIsModalOpen(false);
        resetForm();
        await fetchStudents(true);
      } else {
        toast.error("Student not found");
      }
    } catch (e) {
      toast.error("Error adding class");
    }
  };

  const openRemarkModal = (student: Student) => {
    const usesFollowUp = shouldUseFollowUp(student);
    setRemarkStudent(student);
    setRemarkDraft(student.remark || "");
    setFollowUpDateDraft(
      student.followUpDate
        ? format(new Date(student.followUpDate), "yyyy-MM-dd")
        : format(new Date(), "yyyy-MM-dd"),
    );
    setFollowUpStageDraft(
      student.followUpStage === "second" ||
        student.followUpStage === "not_interested" ||
        student.followUpStage === "joined"
        ? student.followUpStage
        : usesFollowUp && student.remark
          ? "second"
          : "first",
    );
    setRemarkModalOpen(true);
    setShowDropdown(null);
  };

  const handleSaveRemark = async () => {
    if (!remarkStudent) return;

    setSavingRemark(true);
    try {
      const trimmedRemark = remarkDraft.trim();
      const remarkUpdatedAt = new Date().toISOString();
      const usesFollowUp = shouldUseFollowUp(remarkStudent);
      if (usesFollowUp && trimmedRemark === "") {
        toast.error("Follow-up note is required");
        return;
      }
      const nextFollowUpDate =
        followUpStageDraft === "not_interested" ||
        followUpStageDraft === "joined"
          ? null
          : new Date(`${followUpDateDraft}T00:00:00`).toISOString();
      const nextFollowUpStage = followUpStageDraft;
      if (
        usesFollowUp &&
        followUpStageDraft !== "not_interested" &&
        followUpStageDraft !== "joined" &&
        !followUpDateDraft
      ) {
        toast.error("Follow-up date is required");
        return;
      }
      const followUpPayload = usesFollowUp
        ? {
            followUpDate: nextFollowUpDate,
            followUpStage: nextFollowUpStage,
            followUpHistory: [
              ...(remarkStudent.followUpHistory || []).filter(
                (entry) => entry.stage !== followUpStageDraft,
              ),
              {
                stage: followUpStageDraft,
                date: nextFollowUpDate,
              },
            ],
          }
        : {
            followUpDate: remarkStudent.followUpDate || null,
            followUpStage: remarkStudent.followUpStage || null,
            followUpHistory: remarkStudent.followUpHistory || [],
          };
      const db = getFirestore(app);
      await updateDoc(doc(db, "students", remarkStudent.id), {
        remark: trimmedRemark,
        remarkUpdatedAt,
        ...followUpPayload,
      });
      recordStudentActivity({
        studentId: remarkStudent.id,
        studentName: remarkStudent.username,
        prnNumber: remarkStudent.PrnNumber,
        action: usesFollowUp ? "Follow-up updated" : "Remark updated",
        details: usesFollowUp
          ? `Follow-up stage set to ${nextFollowUpStage.replaceAll("_", " ")}.`
          : "Student remark updated.",
      });
      // The current page state is updated below; discard the shared snapshot
      // so a later visit reloads the changed remark immediately.
      studentListCache = null;

      setStudents((prev) =>
        prev.map((student) =>
          student.id === remarkStudent.id
            ? {
                ...student,
                remark: trimmedRemark,
                remarkUpdatedAt,
                ...followUpPayload,
              }
            : student,
        ),
      );

      toast.success("Remark saved!");
      setRemarkModalOpen(false);
      setRemarkStudent(null);
      setRemarkDraft("");
      setFollowUpDateDraft("");
      setFollowUpStageDraft("first");
    } catch (e) {
      toast.error("Failed to save remark");
    } finally {
      setSavingRemark(false);
    }
  };

  const handleEditStudent = (student: Student) => {
    if (!student.PrnNumber) {
      toast.error("Contact admin for PRN");
      return;
    }
    if (!student.courses?.length) {
      toast.error("No courses to edit");
      return;
    }
    setEditingStudent(student);
    setShowEditCourseModal(true);
    setShowDropdown(null);
  };

  const handleEditCourse = (idx: number) => {
    if (!editingStudent) return;
    const c = editingStudent.courses[idx];
    if (typeof c === "string") {
      toast.error("Cannot edit basic format");
      return;
    }
    setEditingCourseIndex(idx);
    setEditCourseFields({
      name: c.name || "",
      classNumber: c.classNumber || "",
      level: c.level || "1",
      status: c.status || "ongoing",
      completed: c.completed || false,
      startDate: c.startDate || format(new Date(), "yyyy-MM-dd"),
    });
  };

  const handleSaveEditedCourse = async () => {
    if (!editingStudent || editingCourseIndex === null) return;
    if (
      !editCourseFields.name.trim() ||
      !editCourseFields.classNumber.trim() ||
      !editCourseFields.level.trim()
    ) {
      toast.error("All fields required");
      return;
    }
    try {
      const db = getFirestore(app);
      const snap = await getDocs(
        query(
          collection(db, "students"),
          where("PrnNumber", "==", editingStudent.PrnNumber),
        ),
      );
      if (!snap.empty) {
        const current = [...(snap.docs[0].data().courses || [])];
        current[editingCourseIndex] = {
          name: editCourseFields.name.trim(),
          classNumber: editCourseFields.classNumber.trim(),
          level: editCourseFields.level.trim(),
          status: editCourseFields.status,
          completed: editCourseFields.completed,
          startDate: editCourseFields.startDate,
        };
        await updateDoc(doc(db, "students", snap.docs[0].id), {
          courses: current,
        });
        recordStudentActivity({
          studentId: snap.docs[0].id,
          studentName: editingStudent.username,
          prnNumber: editingStudent.PrnNumber,
          action: "Course updated",
          details: `${editCourseFields.name.trim()} (level ${editCourseFields.level.trim()}, class ${editCourseFields.classNumber.trim()}) updated.`,
        });
        toast.success("Course updated!");
        setEditingCourseIndex(null);
        await fetchStudents(true);
      } else {
        toast.error("Student not found");
      }
    } catch (e) {
      toast.error("Error updating course");
    }
  };

  const handleDeleteCourse = async (idx: number) => {
    if (!editingStudent || !confirm("Delete this course?")) return;
    try {
      const db = getFirestore(app);
      const snap = await getDocs(
        query(
          collection(db, "students"),
          where("PrnNumber", "==", editingStudent.PrnNumber),
        ),
      );
      // console.log(snap);
      if (!snap.empty) {
        const current = [...(snap.docs[0].data().courses || [])];
        current.splice(idx, 1);
        await updateDoc(doc(db, "students", snap.docs[0].id), {
          courses: current,
        });
        const deletedCourse = editingStudent.courses[idx];
        recordStudentActivity({
          studentId: snap.docs[0].id,
          studentName: editingStudent.username,
          prnNumber: editingStudent.PrnNumber,
          action: "Course deleted",
          details:
            typeof deletedCourse === "string"
              ? `${deletedCourse} removed.`
              : `${deletedCourse?.name || "Course"} (level ${deletedCourse?.level || "—"}) removed.`,
        });
        toast.success("Course deleted!");
        setEditingStudent((prev) => {
          if (!prev) return prev;
          const u = [...prev.courses];
          u.splice(idx, 1);
          return { ...prev, courses: u };
        });
        await fetchStudents(true);
      } else {
        toast.error("Student not found");
      }
    } catch (e) {
      toast.error("Error deleting course");
    }
  };

  // Portal dropdown
  function PortalDropdown({
    open,
    anchorRef,
    children,
  }: {
    open: boolean;
    anchorRef: React.RefObject<HTMLButtonElement>;
    children: React.ReactNode;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
      if (open && anchorRef?.current && ref.current) {
        const r = anchorRef.current.getBoundingClientRect();
        ref.current.style.position = "absolute";
        ref.current.style.top = `${r.bottom + window.scrollY + 4}px`;
        ref.current.style.left = `${r.right + window.scrollX - 192}px`;
        ref.current.style.zIndex = "9999";
      }
    }, [open, anchorRef]);
    if (!open || typeof window === "undefined") return null;
    return createPortal(<div ref={ref}>{children}</div>, document.body);
  }

  // ── Stat counts ────────────────────────────────────────────────────────────
  const statCounts = useMemo(() => {
    const active = students.filter((s) => s.status !== "pending");
    return {
      total: active.length,
      active: active.filter((s) => getDerivedStatus(s) === "active").length,
      ongoing: active.filter(
        (s) =>
          s.courses.length > 0 &&
          s.courses.some(
            (c) =>
              c.completed !== true &&
              (!c.status || c.status.toLowerCase() !== "complete"),
          ),
      ).length,
      completed: active.filter((s) => getDerivedStatus(s) === "completed")
        .length,
      needsTrainer: active.filter(
        (s) => getDerivedStatus(s) === "pending_trainer",
      ).length,
      noCourse: active.filter((s) => getDerivedStatus(s) === "no_course")
        .length,
      activeStatus: active.filter(
        (s) => getActivityStatus(s) === "active",
      ).length,
      inactiveStatus: active.filter(
        (s) => getActivityStatus(s) === "inactive",
      ).length,
      incompleteStatus: active.filter(
        (s) => getActivityStatus(s) === "incomplete",
      ).length,
    };
  }, [students]);

  // ── Trainer list for filter dropdown ──────────────────────────────────────
  const getActiveTrainerAllocations = useCallback((student: Student) => {
    return (student.courses || [])
      .filter(
        (c): c is Course =>
          typeof c !== "string" &&
          c.completed !== true &&
          (!c.status || c.status.toLowerCase() !== "complete"),
      )
      .map((c) => ({
        courseLabel: `${c.name || "Untitled course"}${c.level ? ` L${c.level}` : ""}`,
        trainerLabel: c.trainerName?.trim() || "",
      }));
  }, []);

  const getTrainerColumnEntries = useCallback(
    (student: Student) => {
      const allocations = getActiveTrainerAllocations(student);
      const hasMultipleCourses = allocations.length > 1;

      return allocations.map((allocation) => ({
        ...allocation,
        title: hasMultipleCourses
          ? allocation.trainerLabel
            ? `${allocation.courseLabel} - ${allocation.trainerLabel}`
            : allocation.courseLabel
          : allocation.trainerLabel || "Unassigned",
      }));
    },
    [getActiveTrainerAllocations],
  );

  const filteredActivityEntries = useMemo(() => {
    const searchTerm = activitySearch.trim().toLocaleLowerCase();
    if (!searchTerm) return activityEntries;

    return activityEntries.filter((entry) =>
      [
        entry.actorName,
        entry.actorRole,
        entry.studentName,
        entry.prnNumber,
        entry.action,
        entry.details,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase()
        .includes(searchTerm),
    );
  }, [activityEntries, activitySearch]);

  // ── Tabs ───────────────────────────────────────────────────────────────────
  const TABS = [
    { key: "all", label: "All", count: statCounts.total },
    { key: "ongoing", label: "Ongoing", count: statCounts.ongoing },
    { key: "hold", label: "Completed", count: statCounts.completed },
    { key: "no_course", label: "No Course", count: statCounts.noCourse },
  ];

  // ══════════════════════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════════════════════
  if (authLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-gray-500">
        Checking access…
      </div>
    );
  }

  if (!canViewStudentList) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-gray-600">
        You don’t have permission to view student records.
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#f9f9f8]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />

      {/* ── TOPBAR ─────────────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div
          className="max-w-screen-xl mx-auto px-5 h-13 flex items-center justify-between"
          style={{ height: 52 }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[#9F0712] rounded-lg flex items-center justify-center">
              <GraduationCap className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-gray-900 text-sm tracking-tight">
              Student Management
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> Export
            </Btn>
            {userRole === "admin" && (
              <Btn
                variant="primary"
                size="sm"
                onClick={() => setShowAssignPrnModal(true)}
              >
                <UserPlus className="h-3.5 w-3.5" /> Assign PRN
              </Btn>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-screen-xl mx-auto px-5 py-5">
        {/* ── STAT CARDS ───────────────────────────────────────────────────── */}
        <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-md sm:flex sm:items-center sm:gap-5">
          <div className="mb-2 flex items-center justify-between gap-2 sm:mb-0 sm:w-48 sm:shrink-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-50">
                <UserCheck className="h-4 w-4 text-purple-700" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-700">
                  Student Status
                </p>
                <p className="text-[10px] text-slate-400">
                  Click a status to filter
                </p>
              </div>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-1.5">
            {(
              [
                ["active", "Active", statCounts.activeStatus, "text-emerald-700"],
                ["inactive", "Inactive", statCounts.inactiveStatus, "text-amber-700"],
                ["incomplete", "Incomplete", statCounts.incompleteStatus, "text-red-700"],
              ] as const
            ).map(([status, statusLabel, count, statusColor]) => (
              <button
                key={status}
                type="button"
                aria-label={`Filter ${statusLabel} students`}
                aria-pressed={activityFilter === status}
                onClick={() => {
                  setActiveTab("all");
                  setTrainerFilter("");
                  setActivityFilter(status);
                  setPage(1);
                }}
                className={`rounded-lg border px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9F0712]/40 ${
                  activityFilter === status
                    ? "border-[#9F0712]/30 bg-rose-50/70 shadow-sm"
                    : "border-slate-100 bg-slate-50 hover:border-slate-200 hover:bg-white"
                }`}
              >
                <span className={`block text-base font-bold leading-none tabular-nums ${statusColor}`}>
                  {count}
                </span>
                <span className="mt-1 block truncate text-[10px] font-medium text-slate-500">
                  {statusLabel}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ── FILTER TOOLBAR ───────────────────────────────────────────────── */}
        <div className="bg-white border border-[#9F0712]/10 rounded-xl p-3 mb-3 flex flex-col gap-3">
          {/* Row 1: Search + filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                aria-label="Search students"
                aria-keyshortcuts="/"
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or PRN…"
                className="w-full pl-8 pr-8 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#9F0712] transition-all"
              />
              {searchTerm ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2"
                  onClick={() => setSearchTerm("")}
                >
                  <XCircle className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600" />
                </button>
              ) : (
                <kbd
                  title="Press / for quick search"
                  aria-label="Quick search shortcut: /"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] text-gray-400"
                >
                  /
                </kbd>
              )}
            </div>
            <select
              aria-label="Center"
              value={centerFilter}
              onChange={(e) => setCenterFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#9F0712] min-w-[140px]"
            >
              <option value="">All Centers</option>
              <option value="Kalyani Nagar">Kalyani Nagar</option>
              <option value="Viman Nagar">Viman Nagar</option>
              <option value="Magarpatta">Magarpatta</option>
              <option value="Kharadi">Kharadi</option>
            </select>
            <select
              aria-label="Trainer"
              value={trainerFilter}
              onChange={(e) => setTrainerFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#9F0712] min-w-[140px]"
            >
              <option value="">All Trainers</option>
              <option value="None Assigned">None Assigned</option>
              {trainerFilterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Status"
              value={activityFilter}
              onChange={(e) =>
                setActivityFilter(e.target.value as ActivityStatus | "")
              }
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#9F0712] min-w-[140px]"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="incomplete">Incomplete</option>
            </select>
            <select
              aria-label="Follow-up"
              value={followUpFilter}
              onChange={(e) =>
                setFollowUpFilter(e.target.value as FollowUpFilter)
              }
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#9F0712] min-w-[160px]"
            >
              <option value="">All Follow-ups</option>
              <option value="first">First follow-up</option>
              <option value="second">Second follow-up</option>
              <option value="not_interested">Not interested</option>
              <option value="joined">Joined</option>
            </select>
            <input
              type="date"
              aria-label="Next follow-up date"
              value={nextFollowUpDateFilter}
              onChange={(event) =>
                setNextFollowUpDateFilter(event.target.value)
              }
              className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-[#9F0712] min-w-[160px]"
              title="Filter by Next Follow Up date"
            />
            {activeFilterChips.length > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-[#9F0712] hover:bg-[#9F0712]/5"
              >
                Clear all
              </button>
            )}
          </div>

          {activeFilterChips.length > 0 && (
            <div
              aria-label="Active filters"
              className="flex flex-wrap items-center gap-2"
            >
              {activeFilterChips.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.clear}
                  aria-label={`Remove ${filter.label} filter`}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#9F0712]/15 bg-[#9F0712]/5 px-2.5 py-1 text-xs font-medium text-[#9F0712] hover:bg-[#9F0712]/10"
                >
                  <span className="truncate">{filter.label}</span>
                  <XCircle aria-hidden className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Row 2: Tabs + refresh */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              <div className="flex bg-gray-100 rounded-lg p-0.5 gap-0.5">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setActiveTab(t.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${activeTab === t.key ? "bg-white text-[#9F0712] shadow-sm" : "text-gray-500 hover:text-[#9F0712]"}`}
                  >
                    {t.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-[#9F0712] ${
                        activeTab === t.key
                          ? "bg-[#9F0712]/10"
                          : "bg-[#9F0712]/5"
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">
                {filteredStudents.length} results
              </span>
              <button
                onClick={async () => {
                  setRefreshing(true);
                  await fetchStudents(true);
                  await fetchTrainers(true);
                }}
                disabled={refreshing || loading}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
                />{" "}
                Refresh
              </button>
              <details ref={columnsMenuRef} className="relative">
                <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-600 shadow-sm hover:border-gray-300 hover:text-[#9F0712]">
                  <Eye aria-hidden className="h-4 w-4" />
                  Columns
                </summary>
                <div className="absolute right-0 top-10 z-40 w-56 rounded-xl border border-gray-200 bg-white p-2 shadow-xl">
                  <div className="border-b border-gray-100 px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Show columns
                  </div>
                  {STUDENT_LIST_OPTIONAL_COLUMNS.map(({ id, label }) => (
                    <label
                      key={id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-gray-700 hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={!hiddenColumns[id]}
                        onChange={() =>
                          setHiddenColumns((current) => ({
                            ...current,
                            [id]: !current[id],
                          }))
                        }
                        className="accent-[#9F0712]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </details>
              <Btn
                variant="primary"
                size="sm"
                className="!bg-red-800 !text-white !border-red-800 hover:!bg-red-900"
                onClick={() => {
                  setActivityModalOpen(true);
                  setSelectedActivityIds(new Set());
                  activityCursor.current = null;
                  void loadStudentActivity();
                }}
              >
                <History className="h-3.5 w-3.5" /> Activity
              </Btn>
            </div>
          </div>
        </div>

        {/* ── TABLE ────────────────────────────────────────────────────────── */}
        {STUDENT_LIST_OPTIONAL_COLUMNS.some(({ id }) => hiddenColumns[id]) && (
          <style>{`
            ${STUDENT_LIST_OPTIONAL_COLUMNS.map(
              ({ id }, index) =>
                hiddenColumns[id]
                  ? `.student-list-table > thead > tr > :nth-child(${index + 2}), .student-list-table > tbody > tr > :nth-child(${index + 2}) { display: none !important; }`
                  : "",
            ).join("\n")}
          `}</style>
        )}
        <div className="bg-white border border-[#9F0712]/10 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="flex gap-4 items-center py-3 border-b border-gray-100 last:border-0"
                >
                  <div className="w-8 h-8 rounded-full bg-gray-100 animate-pulse flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-gray-100 rounded-full animate-pulse w-40" />
                    <div className="h-2.5 bg-gray-50 rounded-full animate-pulse w-24" />
                  </div>
                  <div className="h-5 w-20 bg-gray-100 rounded-full animate-pulse" />
                  <div className="h-5 w-28 bg-gray-100 rounded-full animate-pulse hidden md:block" />
                  <div className="h-5 w-24 bg-gray-100 rounded-full animate-pulse hidden lg:block" />
                </div>
              ))}
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-20 text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gray-100 mb-4">
                <Users className="h-6 w-6 text-gray-400" />
              </div>
              <p className="text-sm font-semibold text-gray-800">
                No students found
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Try adjusting your filters or search term.
              </p>
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="mt-4 px-4 py-2 bg-[#9F0712] text-white text-xs font-semibold rounded-lg hover:bg-[#9F0712]/90"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="student-list-table w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100  bg-gradient-to-r from-[#991b1b] to-[#7f1d1d]  text-white">
                    <th className="px-3 py-2.5 text-left">
                      <button
                        onClick={() => handleSort("username")}
                        className="flex items-center gap-1 text-[11px] font-semibold text-white uppercase tracking-wider "
                      >
                        Student <SortIcon col="username" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-white uppercase tracking-wider">
                      Course
                    </th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-white uppercase tracking-wider">
                      Trainer
                    </th>
                    <th className="px-3 py-2.5 text-left ">
                      <button
                        onClick={() => handleSort("completedTasks")}
                        className="flex items-center gap-1 text-[11px] font-semibold text-white uppercase tracking-wider hover:text-white"
                      >
                        Last Class <SortIcon col="completedTasks" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-white uppercase tracking-wider">
                      Remark
                    </th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-semibold  uppercase tracking-wider sticky right-0 bg-gradient-to-r from-[#991b1b] to-[#7f1d1d]  text-white ">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedStudents.map((student) => {
                    const derivedStatus = getDerivedStatus(student);
                    const latestClassDate = getLatestClassDate(student);
                    const activityStatus = latestClassDate
                      ? getActivityStatus(student)
                      : null;
                    const activityStatusConfig = activityStatus
                      ? ACTIVITY_STATUS_CONFIG[activityStatus]
                      : null;
                    const studentStatusLabel =
                      derivedStatus === "completed"
                        ? "Completed"
                        : activityStatusConfig?.label ?? "No activity";
                    const studentStatusDotClass =
                      activityStatus === "active"
                        ? "bg-emerald-500"
                        : activityStatus === "inactive"
                          ? "bg-amber-500"
                          : activityStatus === "incomplete"
                            ? "bg-red-500"
                            : "bg-gray-400";
                    const usesFollowUp = shouldUseFollowUp(student);
                    const followUpDisplayLabel = usesFollowUp
                      ? getFollowUpDisplayLabel(student)
                      : null;
                    const followUpHistoryLabels = usesFollowUp
                      ? getFollowUpHistoryLabels(student)
                      : [];
                    const remarkActionLabel = getRemarkActionLabel(student);
                    const lastTask = student.tasks
                      .filter((t) => t.status.toLowerCase() === "complete")
                      .sort(
                        (a, b) =>
                          new Date(b.dateTime).getTime() -
                          new Date(a.dateTime).getTime(),
                      )[0];
                    const lastClassProgress = getLastClassProgress(
                      student,
                      lastTask,
                    );
                    const lastCompletedCourse = getLastCompletedCourse(
                      student,
                      lastTask,
                    );
                    const activeCourses = student.courses.filter(
                      (c) =>
                        c.completed !== true &&
                        (!c.status || c.status.toLowerCase() !== "complete"),
                    );
                    const trainerEntries = getTrainerColumnEntries(student);
                    const lastCompletedCourseLabel =
                      getCourseDisplayLabel(lastCompletedCourse);
                    const lastCompletedTrainerLabel =
                      lastCompletedCourse?.trainerName?.trim() ||
                      student.trainerName ||
                      "Unassigned";
                    const previewCourseEntries =
                      activeCourses.length > 0
                        ? activeCourses.map((course) => {
                            const courseLabel = getCourseDisplayLabel(course);
                            const trainerLabel =
                              course.trainerName?.trim() ||
                              trainerEntries.find(
                                (entry) => entry.courseLabel === courseLabel,
                              )?.trainerLabel ||
                              student.trainerName ||
                              "Unassigned";

                            return { courseLabel, trainerLabel };
                          })
                        : lastCompletedCourse
                          ? [
                              {
                                courseLabel: lastCompletedCourseLabel,
                                trainerLabel: lastCompletedTrainerLabel,
                              },
                            ]
                          : [
                              {
                                courseLabel:
                                  student.courses.length > 0
                                    ? "All courses completed"
                                    : "No course assigned",
                                trainerLabel:
                                  student.trainerName || "Unassigned",
                              },
                            ];
                    const showStudentPreview =
                      hoveredPreviewStudentId === student.id;
                    const openStudentPreview = (
                      event:
                        | React.MouseEvent<HTMLDivElement>
                        | React.FocusEvent<HTMLDivElement>,
                    ) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      setPreviewCardPlacement(
                        window.innerHeight - rect.bottom < 340
                          ? "top"
                          : "bottom",
                      );
                      setHoveredPreviewStudentId(student.id);
                    };
                    return (
                      <tr
                        key={student.id}
                        onClick={() => {
                          if (!student.PrnNumber) {
                            toast.error("Contact admin for PRN");
                            return;
                          }
                          router.push(`/${student.PrnNumber}`);
                        }}
                        className="cursor-pointer transition-colors hover:bg-gray-50"
                      >
                        {/* Student */}
                        <td className="px-3 py-3 min-w-[180px]">
                          <div
                            className="relative flex items-center gap-2.5"
                            onMouseEnter={openStudentPreview}
                            onMouseLeave={() =>
                              setHoveredPreviewStudentId((current) =>
                                current === student.id ? null : current,
                              )
                            }
                            onFocus={openStudentPreview}
                            onBlur={() =>
                              setHoveredPreviewStudentId((current) =>
                                current === student.id ? null : current,
                              )
                            }
                          >
                            <div
                              className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full text-white ${getStudentAvatarColor(student.id)}`}
                            >
                              {student.profileimage ? (
                                <Image
                                  src={student.profileimage}
                                  alt={student.username}
                                  width={48}
                                  height={48}
                                  loader={
                                    isCloudinaryImage(student.profileimage)
                                      ? cloudinaryAvatarLoader
                                      : undefined
                                  }
                                  loading="lazy"
                                  sizes="48px"
                                  className="w-full h-full object-cover rounded-full"
                                  onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    target.onerror = null;
                                    target.src = "/assets/logo1.png";
                                  }}
                                />
                              ) : (
                                <span className="text-xs font-bold text-white">
                                  {getStudentInitials(student.username)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 truncate">
                                <span
                                  role="img"
                                  aria-label={`Status: ${studentStatusLabel}`}
                                  title={studentStatusLabel}
                                  className={`inline-block h-3 w-3 flex-shrink-0 rounded-full border border-white ring-1 ring-black/10 ${studentStatusDotClass}`}
                                />
                                {student.username}
                              </p>
                              <p className="text-xs text-gray-400 font-mono truncate">
                                {student.PrnNumber || (
                                  <span className="text-red-500 font-sans font-medium not-italic">
                                    No PRN
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Courses */}
                        <td className="px-3 py-3">
                          {activeCourses.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {activeCourses.slice(0, 2).map((c, i) => (
                                <span
                                  key={i}
                                  className="text-xs bg-gradient-to-r from-[#991b1b] to-[#7f1d1d]  text-white px-2 py-0.5 rounded-md font-medium whitespace-nowrap"
                                >
                                  {c.name}
                                  {c.level ? ` L${c.level}` : ""}
                                </span>
                              ))}
                              {activeCourses.length > 2 && (
                                <span className="text-xs text-gray-400 font-medium">
                                  +{activeCourses.length - 2}
                                </span>
                              )}
                            </div>
                          ) : student.courses.length > 0 ? (
                            <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-medium whitespace-nowrap">
                              {lastCompletedCourseLabel || "All completed"}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400 italic">
                              —
                            </span>
                          )}
                        </td>

                        {/* Trainer */}
                        <td className="px-3 py-3">
                          {trainerEntries.some((item) => item.trainerLabel) ? (
                            <div className="space-y-0.5">
                              {trainerEntries.slice(0, 2).map((c, i) => (
                                <p
                                  key={i}
                                  className="text-xs text-gray-700 font-medium"
                                  title={c.title}
                                >
                                  {trainerEntries.length > 1 ? (
                                    c.trainerLabel ? (
                                      <>
                                        <span>{c.courseLabel}</span>
                                        {" - "}
                                        <span className="font-semibold text-gray-900">
                                          {c.trainerLabel}
                                        </span>
                                      </>
                                    ) : (
                                      <span>{c.courseLabel}</span>
                                    )
                                  ) : (
                                    <span className="font-semibold text-gray-900">
                                      {c.trainerLabel || "Unassigned"}
                                    </span>
                                  )}
                                </p>
                              ))}
                              {trainerEntries.length > 2 && (
                                <p className="text-[11px] text-gray-400 font-medium">
                                  +{trainerEntries.length - 2} more
                                </p>
                              )}
                            </div>
                          ) : lastCompletedCourse ? (
                            <p
                              className="text-xs text-gray-700 font-medium"
                              title={`${lastCompletedCourseLabel} - ${lastCompletedTrainerLabel}`}
                            >
                              <span className="font-semibold text-gray-900">
                                {lastCompletedTrainerLabel}
                              </span>
                            </p>
                          ) : activeCourses.length > 0 ? (
                            canAssignTrainer ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedStudentForTrainer(student);
                                  setAssignTrainerModalOpen(true);
                                }}
                                className="text-xs text-[#9F0712] font-semibold hover:text-[#9F0712]/90 hover:underline transition-colors"
                              >
                                + Assign
                              </button>
                            ) : (
                              <span className="text-xs text-gray-300">—</span>
                            )
                          ) : (
                            <span className="text-xs text-gray-300">—</span>
                          )}
                        </td>

                        {/* Last class */}
                        <td className="px-3 py-3 max-w-[200px]">
                          {lastTask ? (
                            <div>
                              {lastClassProgress && (
                                <p className="inline-flex items-center gap-1 rounded-md bg-[#9F0712]/10 px-1 py-0.5 text-[10px] font-semibold text-[#9F0712] mt-1">
                                  <span className="uppercase tracking-wide">
                                    Class No.
                                  </span>
                                  <span>
                                    {lastClassProgress.completed}
                                    {lastClassProgress.total
                                      ? `/${lastClassProgress.total}`
                                      : ""}
                                  </span>
                                </p>
                              )}
                              <p className="text-xs text-gray-700 truncate">
                                {lastTask.task}
                              </p>
                              <p className="text-[11px] text-gray-400 mt-0.5">
                                {format(
                                  new Date(lastTask.dateTime),
                                  "dd MMM yyyy",
                                )}
                              </p>
                              {latestClassDate && activityStatusConfig && (
                                <>
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold mt-1 ${activityStatusConfig.cls}`}
                                  >
                                    {activityStatusConfig.label}
                                  </span>
                                  {usesFollowUp && followUpDisplayLabel && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setFollowUpDetailStudent(student);
                                      }}
                                      className="block text-[10px] text-amber-700 mt-1 font-semibold hover:underline"
                                    >
                                      See follow-up detail
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-gray-300 italic">
                              No activity
                            </span>
                          )}
                        </td>

                        {/* Remark */}
                        <td
                          className="px-3 py-3 max-w-[240px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="space-y-1">
                            {student.remark ? (
                              <p
                                className="text-xs text-gray-700 line-clamp-2"
                                title={student.remark}
                              >
                                {student.remark}
                              </p>
                            ) : (
                              <span className="text-xs italic text-gray-300">
                                —
                              </span>
                            )}
                            <button
                              onClick={() => openRemarkModal(student)}
                              className="text-[11px] font-semibold text-[#9F0712] hover:underline"
                            >
                              {remarkActionLabel}
                            </button>
                            {student.remarkUpdatedAt && (
                              <p className="text-[10px] text-gray-400">
                                {format(
                                  new Date(student.remarkUpdatedAt),
                                  "dd MMM yyyy hh:mm a",
                                )}
                              </p>
                            )}
                            {usesFollowUp && followUpDisplayLabel && (
                              <button
                                onClick={() =>
                                  setFollowUpDetailStudent(student)
                                }
                                className="text-[11px] font-semibold text-amber-700 hover:underline"
                              >
                                See follow-up detail
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Actions */}
                        <td
                          className="px-3 py-3 text-right sticky right-0 bg-white"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Inline quick actions */}
                          <div className="flex items-center justify-end gap-1">
                            {derivedStatus === "pending_trainer" &&
                              canAssignTrainer && (
                                <button
                                  onClick={() => {
                                    setSelectedStudentForTrainer(student);
                                    setAssignTrainerModalOpen(true);
                                  }}
                                  className="hidden sm:flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#9F0712] bg-[#9F0712]/10 hover:bg-[#9F0712]/15 rounded-md transition-colors"
                                >
                                  <UserCheck className="h-3 w-3" /> Assign
                                </button>
                              )}
                            {derivedStatus !== "no_course" && (
                              <button
                                type="button"
                                aria-label="Record class"
                                title="Record class"
                                onClick={() => handleAddClass(student)}
                                className="p-1.5 text-[#9F0712] bg-[#9F0712]/10 hover:bg-[#9F0712]/15 rounded-md transition-colors"
                              >
                                <MdAdd size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Add course"
                              title="Add course"
                              onClick={() => {
                                if (!student.PrnNumber) {
                                  toast.error("Contact admin for PRN");
                                  return;
                                }
                                setCourseStudent(student);
                                setShowNewCourseModal(true);
                              }}
                              className="p-1.5 text-[#9F0712] bg-[#9F0712]/10 hover:bg-[#9F0712]/15 rounded-md transition-colors"
                            >
                              <BookPlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              ref={(el) => {
                                actionBtnRefs.current[student.id] = el;
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowDropdown(
                                  showDropdown === student.id
                                    ? null
                                    : student.id,
                                );
                              }}
                              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors dropdown-trigger shadow-md shadow-gray-400 mx-auto"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Portal dropdown */}
                          {actionBtnRefs.current[student.id] &&
                            (() => {
                              const anchorRef = {
                                current: actionBtnRefs.current[student.id]!,
                              };
                              return (
                                <PortalDropdown
                                  open={showDropdown === student.id}
                                  anchorRef={anchorRef}
                                >
                                  <AnimatePresence>
                                    {showDropdown === student.id && (
                                      <motion.div
                                        initial={{
                                          opacity: 0,
                                          scale: 0.96,
                                          y: -4,
                                        }}
                                        animate={{ opacity: 1, scale: 1, y: 0 }}
                                        exit={{
                                          opacity: 0,
                                          scale: 0.96,
                                          y: -4,
                                        }}
                                        transition={{ duration: 0.1 }}
                                        className="w-48 bg-white border border-[#9F0712]/10 rounded-xl shadow-xl py-1 dropdown-menu overflow-hidden"
                                      >
                                        {[
                                          {
                                            label: "View Details",
                                            icon: Eye,
                                            onClick: () => {
                                              const courseDetailUrl =
                                                getStudentCourseDetailUrl(
                                                  student,
                                                );
                                              if (!courseDetailUrl) return;
                                              router.push(courseDetailUrl);
                                            },
                                          },
                                          {
                                            label: "Record Class",
                                            icon: MdAdd,
                                            onClick: () => {
                                              handleAddClass(student);
                                              setShowDropdown(null);
                                            },
                                          },
                                          {
                                            label: usesFollowUp
                                              ? "Follow-up"
                                              : "Add Remark",
                                            icon: BookOpen,
                                            onClick: () =>
                                              openRemarkModal(student),
                                          },
                                          {
                                            label: "Add Course",
                                            icon: BookPlus,
                                            onClick: () => {
                                              if (!student.PrnNumber) {
                                                toast.error(
                                                  "Contact admin for PRN",
                                                );
                                                return;
                                              }
                                              setCourseStudent(student);
                                              setShowNewCourseModal(true);
                                              setShowDropdown(null);
                                            },
                                          },
                                          ...(canAssignTrainer
                                            ? [
                                                {
                                                  label: "Assign Trainer",
                                                  icon: UserCheck,
                                                  onClick: () => {
                                                    setSelectedStudentForTrainer(
                                                      student,
                                                    );
                                                    setAssignTrainerModalOpen(
                                                      true,
                                                    );
                                                    setShowDropdown(null);
                                                  },
                                                },
                                              ]
                                            : []),
                                          {
                                            label: "Edit Student",
                                            icon: UserPlus,
                                            onClick: () =>
                                              handleEditStudent(student),
                                          },
                                        ].map(
                                          ({ label, icon: Icon, onClick }) => (
                                            <button
                                              key={label}
                                              onClick={onClick}
                                              className="flex items-center w-full gap-2.5 px-3.5 py-2 text-xs text-gray-700 hover:bg-[#9F0712]/5 hover:text-[#9F0712] transition-colors"
                                            >
                                              <Icon className="h-3.5 w-3.5 opacity-60 flex-shrink-0" />
                                              {label}
                                            </button>
                                          ),
                                        )}
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </PortalDropdown>
                              );
                            })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ── PAGINATION ───────────────────────────────────────────────── */}
          {!loading && filteredStudents.length > 0 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span>Rows per page:</span>
                {PAGE_SIZES.map((n) => (
                  <button
                    key={n}
                    onClick={() => {
                      setPageSize(n);
                      setPage(1);
                    }}
                    className={`px-2 py-0.5 rounded font-semibold transition-colors ${pageSize === n ? "bg-[#9F0712] text-white" : "hover:bg-[#9F0712]/5 text-gray-600 hover:text-[#9F0712]"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span>
                  {(page - 1) * pageSize + 1}–
                  {Math.min(page * pageSize, filteredStudents.length)} of{" "}
                  {filteredStudents.length}
                </span>
                <div className="flex gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const start = Math.max(
                      1,
                      Math.min(page - 2, totalPages - 4),
                    );
                    const p = start + i;
                    if (p > totalPages) return null;
                    return (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors ${p === page ? "bg-[#9F0712] text-white" : "hover:bg-[#9F0712]/5 text-gray-600 hover:text-[#9F0712]"}`}
                      >
                        {p}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 transition-colors"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={activityModalOpen}
        onClose={() => {
          setActivityModalOpen(false);
          setSelectedActivityIds(new Set());
        }}
        title={
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9F0712]/10 text-[#9F0712]">
              <History className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-sm font-bold text-gray-900">
                Student activity
              </span>
              <span className="mt-0.5 block text-xs font-normal text-gray-500">
                Recent changes to student records
              </span>
            </span>
          </div>
        }
        width="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={activitySearch}
              onChange={(event) => setActivitySearch(event.target.value)}
              placeholder="Search by student, trainer name, action or PRN No"
              aria-label="Search student activity"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-800 outline-none transition focus:border-[#9F0712] focus:bg-white focus:ring-2 focus:ring-[#9F0712]/10"
            />
          </div>
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-800">Recent updates</p>
            {activityEntries.length > 0 && (
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                {activitySearch.trim()
                  ? `${filteredActivityEntries.length} matches`
                  : `${activityEntries.length} loaded`}
              </span>
            )}
          </div>
          {canManageStudentActivity && activityEntries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-3 py-2">
              <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={
                    filteredActivityEntries.length > 0 &&
                    filteredActivityEntries.every((entry) =>
                      selectedActivityIds.has(entry.id),
                    )
                  }
                  onChange={(event) => {
                    const shouldSelect = event.target.checked;
                    setSelectedActivityIds((current) => {
                      const next = new Set(current);
                      filteredActivityEntries.forEach(({ id }) => {
                        if (shouldSelect) next.add(id);
                        else next.delete(id);
                      });
                      return next;
                    });
                  }}
                  disabled={
                    deletingActivity ||
                    activityLoading ||
                    filteredActivityEntries.length === 0
                  }
                  className="h-4 w-4 accent-[#9F0712]"
                  aria-label="Select all matching student activity updates"
                />
                Select all matching ({filteredActivityEntries.length})
              </label>
              {selectedActivityIds.size > 0 && (
                <Btn
                  variant="danger"
                  size="sm"
                  disabled={deletingActivity || activityLoading}
                  onClick={() =>
                    void deleteStudentActivityEntries([
                      ...selectedActivityIds,
                    ])
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingActivity
                    ? "Deleting..."
                    : `Delete selected (${selectedActivityIds.size})`}
                </Btn>
              )}
            </div>
          )}
          {filteredActivityEntries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-colors hover:border-gray-300"
            >
              <div className="flex items-start gap-3">
                {canManageStudentActivity && (
                  <input
                    type="checkbox"
                    checked={selectedActivityIds.has(entry.id)}
                    onChange={(event) => {
                      setSelectedActivityIds((current) => {
                        const next = new Set(current);
                        if (event.target.checked) next.add(entry.id);
                        else next.delete(entry.id);
                        return next;
                      });
                    }}
                    disabled={deletingActivity || activityLoading}
                    className="mt-2 h-4 w-4 shrink-0 accent-[#9F0712]"
                    aria-label={`Select activity update for ${entry.studentName}`}
                  />
                )}
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9F0712]/10 text-[#9F0712]">
                  <History className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <span className="inline-flex max-w-full rounded-full bg-[#9F0712]/5 px-2.5 py-1 text-xs font-semibold text-[#9F0712]">
                        {entry.action}
                      </span>
                      <div className="mt-2 flex items-center gap-2.5">
                        <StudentActivityAvatar
                          name={entry.studentName}
                          imageUrl={entry.studentProfileImage}
                        />
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-gray-900">
                            {entry.studentName}
                          </p>
                          {entry.prnNumber && (
                            <p className="mt-0.5 text-xs text-gray-500">
                              PRN {entry.prnNumber}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                        <Clock className="h-3.5 w-3.5" />
                        {entry.createdAt
                          ? `${format(entry.createdAt, "d MMM yyyy").toLowerCase()} · ${format(entry.createdAt, "h:mm a").toLowerCase()}`
                          : "Time unavailable"}
                      </span>
                      {canManageStudentActivity && (
                        <button
                          type="button"
                          onClick={() =>
                            void deleteStudentActivityEntries([entry.id])
                          }
                          disabled={deletingActivity || activityLoading}
                          aria-label={`Delete activity update for ${entry.studentName}`}
                          title="Delete update"
                          className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-[#9F0712] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  {entry.details && (
                    <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2.5 text-xs leading-5 text-gray-600">
                      {entry.details}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StudentActivityAvatar
                      name={entry.actorName}
                      imageUrl={entry.actorProfileImage}
                    />
                    <span className="min-w-0">
                      <span className="block text-[10px] font-medium uppercase tracking-wide text-gray-400">
                        Changed by
                      </span>
                      <span className="block break-words text-xs font-bold text-gray-800">
                        {entry.actorName}
                      </span>
                    </span>
                    {entry.actorRole && (
                      <ActivityRoleBadge role={entry.actorRole} />
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}

          {activityLoading && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-center gap-2 py-5 text-sm font-medium text-gray-500"
            >
              <RefreshCw className="h-4 w-4 animate-spin text-red-800" />
              <span>Loading activity…</span>
            </div>
          )}
          {!activityLoading && activityError && (
            <div className="py-4 text-center">
              <p className="text-sm text-red-700">{activityError}</p>
              <Btn
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => {
                  activityCursor.current = null;
                  void loadStudentActivity();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </Btn>
            </div>
          )}
          {!activityLoading && !activityError && activityEntries.length === 0 && (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-6 py-10 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-gray-400 shadow-sm">
                <History className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-gray-800">
                No activity yet
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Student record changes will appear here.
              </p>
            </div>
          )}
          {!activityLoading &&
            !activityError &&
            activityEntries.length > 0 &&
            filteredActivityEntries.length === 0 && (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center">
                <p className="text-sm font-semibold text-gray-800">
                  No matching activity
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Try another student, actor, action, or PRN.
                </p>
              </div>
            )}
          {!activityLoading && activityHasMore && (
            <div className="flex justify-center pt-2">
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => void loadStudentActivity(true)}
              >
                See 10 more activities
              </Btn>
            </div>
          )}
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* MODALS                                                               */}
      {/* ════════════════════════════════════════════════════════════════════ */}

      {/* Add Class */}
      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          resetForm();
        }}
        title="Add Class"
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setIsModalOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Btn>
            <Btn onClick={handleSubmit}>
              <MdAdd size={14} /> Add Class
            </Btn>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>PRN</label>
            <input
              className={inputCls + " bg-gray-50 cursor-not-allowed"}
              readOnly
              value={selectedStudent?.PrnNumber || ""}
            />
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as "ongoing" | "complete")
              }
              className={inputCls}
            >
              <option value="ongoing">Ongoing</option>
              <option value="complete">Complete</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Date & Time</label>
            <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-2 ">
              <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={`${inputCls} h-10 justify-start border-none font-normal text-gray-900 shadow-sm hover:bg-white`}
                  >
                    {selectedDateLabel}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 -mt-14" align="start">
                  <Calendar
                    className="[--cell-size:1.55rem] bg-white rounded-2xl "
                    mode="single"
                    selected={parsedDateTime}
                    onSelect={handleDateSelect}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <Input
                type="time"
                value={selectedTime}
                onChange={(e) => handleTimeChange(e.target.value)}
                className={`${inputCls} h-10 border border-gray-200 px-1 py-3`}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Course</label>
            <select
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              className={inputCls}
            >
              <option value="">Select course</option>
              {selectedStudent?.courses?.map((c, i) =>
                typeof c === "string" ? (
                  <option key={i} value={c}>
                    {c}
                  </option>
                ) : (
                  <option
                    key={i}
                    value={c.name + (c.level ? `|${c.level}` : "")}
                  >
                    {c.name}
                    {c.level ? ` (Level ${c.level})` : ""}
                  </option>
                ),
              )}
            </select>
          </div>
          <div>
            <label className={labelCls}>Task Description(s)</label>
            <textarea
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="Enter one task per line"
              rows={5}
              className={inputCls + " resize-none h-auto"}
            />
            <p className="mt-2 text-xs text-gray-400">
              Add multiple tasks by placing each task on a new line. Use
              <span className="font-mono"> | YYYY-MM-DD HH:mm</span> after a
              task to set a custom date/time.
            </p>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!followUpDetailStudent}
        onClose={() => setFollowUpDetailStudent(null)}
        title={`Follow-up Details - ${followUpDetailStudent?.username || ""}`}
        footer={
          <Btn variant="ghost" onClick={() => setFollowUpDetailStudent(null)}>
            Close
          </Btn>
        }
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>PRN</label>
            <input
              className={inputCls + " bg-gray-50 cursor-not-allowed"}
              readOnly
              value={followUpDetailStudent?.PrnNumber || ""}
            />
          </div>
          <div>
            <label className={labelCls}>Follow-up Timeline</label>
            <div className="space-y-2">
              {(followUpDetailStudent
                ? getFollowUpHistoryLabels(followUpDetailStudent)
                : []
              ).length > 0 ? (
                (followUpDetailStudent
                  ? getFollowUpHistoryLabels(followUpDetailStudent)
                  : []
                ).map((label, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800"
                  >
                    {label}
                  </div>
                ))
              ) : followUpDetailStudent ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
                  {getFollowUpDisplayLabel(followUpDetailStudent)}
                </div>
              ) : null}
            </div>
          </div>
          <div>
            <label className={labelCls}>Remark</label>
            <textarea
              className={
                inputCls + " resize-none bg-gray-50 cursor-not-allowed"
              }
              readOnly
              rows={4}
              value={followUpDetailStudent?.remark || ""}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={remarkModalOpen && !!remarkStudent}
        onClose={() => {
          setRemarkModalOpen(false);
          setRemarkStudent(null);
          setRemarkDraft("");
          setFollowUpDateDraft("");
          setFollowUpStageDraft("first");
        }}
        title={`${getRemarkModalCopy(remarkStudent).title} - ${remarkStudent?.username || ""}`}
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setRemarkModalOpen(false);
                setRemarkStudent(null);
                setRemarkDraft("");
                setFollowUpDateDraft("");
                setFollowUpStageDraft("first");
              }}
            >
              Cancel
            </Btn>
            <Btn onClick={handleSaveRemark} disabled={savingRemark}>
              {savingRemark
                ? "Saving..."
                : getRemarkModalCopy(remarkStudent).saveLabel}
            </Btn>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>PRN</label>
            <input
              className={inputCls + " bg-gray-50 cursor-not-allowed"}
              readOnly
              value={remarkStudent?.PrnNumber || ""}
            />
          </div>
          <div>
            <label className={labelCls}>Current Date & Time</label>
            <input
              className={inputCls + " bg-gray-50 cursor-not-allowed"}
              readOnly
              value={format(new Date(), "dd MMM yyyy hh:mm a")}
            />
          </div>
          {remarkStudent && shouldUseFollowUp(remarkStudent) && (
            <>
              <div>
                <label className={labelCls}>Follow-up Stage</label>
                <select
                  value={followUpStageDraft}
                  onChange={(e) =>
                    setFollowUpStageDraft(
                      e.target.value as
                        | "first"
                        | "second"
                        | "not_interested"
                        | "joined",
                    )
                  }
                  className={inputCls}
                >
                  <option value="first">First follow-up</option>
                  <option value="second">Second follow-up</option>
                  <option value="not_interested">Not interested</option>
                  <option value="joined">Joined</option>
                </select>
              </div>
              {followUpStageDraft !== "not_interested" &&
                followUpStageDraft !== "joined" && (
                  <div>
                    <label className={labelCls}>Next Follow Up</label>
                    <input
                      type="date"
                      value={followUpDateDraft}
                      onChange={(e) => setFollowUpDateDraft(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                )}
            </>
          )}
          <div>
            <label className={labelCls}>
              {getRemarkModalCopy(remarkStudent).fieldLabel}
            </label>
            <textarea
              value={remarkDraft}
              onChange={(e) => setRemarkDraft(e.target.value)}
              placeholder={getRemarkModalCopy(remarkStudent).placeholder}
              rows={4}
              className={inputCls + " resize-none"}
            />
          </div>
        </div>
      </Modal>

      {/* Add Course */}
      <Modal
        open={showNewCourseModal}
        onClose={() => {
          setShowNewCourseModal(false);
          setCourseStudent(null);
          setNewCourseFields({
            name: "",
            classNumber: "",
            level: "1",
            status: "ongoing",
            completed: false,
            startDate: format(new Date(), "yyyy-MM-dd"),
          });
        }}
        title="Add New Course"
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setShowNewCourseModal(false);
                setCourseStudent(null);
              }}
            >
              Cancel
            </Btn>
            <Btn
              onClick={async () => {
                if (
                  !newCourseFields.name.trim() ||
                  !newCourseFields.classNumber.trim() ||
                  !newCourseFields.level.trim()
                ) {
                  toast.error("All fields required");
                  return;
                }
                if (!courseStudent) {
                  toast.error("No student selected");
                  return;
                }
                try {
                  const db = getFirestore(app);
                  const snap = await getDocs(
                    query(
                      collection(db, "students"),
                      where("PrnNumber", "==", courseStudent.PrnNumber),
                    ),
                  );
                  if (!snap.empty) {
                    const existing = snap.docs[0].data().courses || [];
                    if (
                      existing.some(
                        (c: Course) =>
                          typeof c === "object" &&
                          c?.name?.toLowerCase() ===
                            newCourseFields.name.trim().toLowerCase() &&
                          c.level === newCourseFields.level.trim(),
                      )
                    ) {
                      alert("Course already exists!");
                      return;
                    }
                    await updateDoc(doc(db, "students", snap.docs[0].id), {
                      courses: arrayUnion({
                        name: newCourseFields.name.trim(),
                        classNumber: newCourseFields.classNumber.trim(),
                        level: newCourseFields.level.trim(),
                        status: newCourseFields.status,
                        completed: newCourseFields.completed,
                        startDate: newCourseFields.startDate,
                      }),
                    });
                    recordStudentActivity({
                      studentId: snap.docs[0].id,
                      studentName: courseStudent.username,
                      prnNumber: courseStudent.PrnNumber,
                      action: "Course added",
                      details: `${newCourseFields.name.trim()} (level ${newCourseFields.level.trim()}, class ${newCourseFields.classNumber.trim()}) added.`,
                    });
                    toast.success("Course added!");
                    setShowNewCourseModal(false);
                    setCourseStudent(null);
                    await fetchStudents(true);
                  } else {
                    toast.error("Student not found");
                  }
                } catch (e) {
                  toast.error("Error adding course");
                }
              }}
            >
              <MdAdd size={14} /> Add Course
            </Btn>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Course Name</label>
            <select
              value={newCourseFields.name}
              onChange={(e) =>
                setNewCourseFields((f) => ({ ...f, name: e.target.value }))
              }
              className={inputCls}
            >
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Start Date</label>
              <input
                type="date"
                value={newCourseFields.startDate}
                onChange={(e) =>
                  setNewCourseFields((f) => ({
                    ...f,
                    startDate: e.target.value,
                  }))
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Total Classes</label>
              <input
                type="text"
                value={newCourseFields.classNumber}
                onChange={(e) =>
                  setNewCourseFields((f) => ({
                    ...f,
                    classNumber: e.target.value,
                  }))
                }
                placeholder="e.g. 24"
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Level</label>
              <input
                type="text"
                value={newCourseFields.level}
                onChange={(e) =>
                  setNewCourseFields((f) => ({ ...f, level: e.target.value }))
                }
                placeholder="e.g. 1"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={newCourseFields.status}
                onChange={(e) =>
                  setNewCourseFields((f) => ({
                    ...f,
                    status: e.target.value,
                    completed: e.target.value === "complete",
                  }))
                }
                className={inputCls}
              >
                <option value="ongoing">Ongoing</option>
                <option value="complete">Complete</option>
              </select>
            </div>
          </div>
        </div>
      </Modal>

      {/* Assign PRN */}
      {showAssignPrnModal && (
        <AssignPrnModal
          isOpen={showAssignPrnModal}
          onClose={() => setShowAssignPrnModal(false)}
          onAssign={fetchStudents}
        />
      )}

      {/* Edit Course */}
      <Modal
        open={showEditCourseModal && !!editingStudent}
        onClose={() => {
          setShowEditCourseModal(false);
          setEditingStudent(null);
          setEditingCourseIndex(null);
        }}
        title={`Edit Courses — ${editingStudent?.username}`}
        width="max-w-3xl"
      >
        {editingStudent && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Current Courses
              </p>
              <div className="space-y-2">
                {editingStudent.courses.map((c, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-xl border transition-colors ${editingCourseIndex === i ? "border-[#9F0712]/40 bg-[#9F0712]/[0.03]" : "border-gray-200 hover:border-[#9F0712]/20"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-800">
                          {typeof c === "string" ? c : c.name}
                        </p>
                        {typeof c !== "string" && (
                          <div className="flex gap-2 mt-1">
                            <span className="text-xs text-gray-400">
                              Lvl {c.level || "—"}
                            </span>
                            <span className="text-xs text-gray-400">·</span>
                            <span className="text-xs text-gray-400">
                              {c.classNumber || "—"} classes
                            </span>
                            <span
                              className={`text-xs px-1.5 py-0 rounded ${c.status === "complete" ? "bg-[#9F0712]/10 text-[#9F0712]" : "bg-[#9F0712]/10 text-[#9F0712]"}`}
                            >
                              {c.status || "ongoing"}
                            </span>
                          </div>
                        )}
                      </div>
                      {typeof c !== "string" && (
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleEditCourse(i)}
                            className="p-1.5 text-[#9F0712] hover:bg-[#9F0712]/5 rounded-lg transition-colors"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-3.5 w-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDeleteCourse(i)}
                            className="p-1.5 text-[#9F0712] hover:bg-[#9F0712]/5 rounded-lg transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                {editingCourseIndex !== null
                  ? "Edit Details"
                  : "Select a course to edit"}
              </p>
              {editingCourseIndex !== null ? (
                <div className="space-y-3">
                  <div>
                    <label className={labelCls}>Course *</label>
                    <select
                      value={editCourseFields.name}
                      onChange={(e) =>
                        setEditCourseFields({
                          ...editCourseFields,
                          name: e.target.value,
                        })
                      }
                      className={inputCls}
                    >
                      <option value="">Select</option>
                      {courses.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Class No. *</label>
                      <input
                        value={editCourseFields.classNumber}
                        onChange={(e) =>
                          setEditCourseFields({
                            ...editCourseFields,
                            classNumber: e.target.value,
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Level *</label>
                      <input
                        value={editCourseFields.level}
                        onChange={(e) =>
                          setEditCourseFields({
                            ...editCourseFields,
                            level: e.target.value,
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Start Date</label>
                      <input
                        type="date"
                        value={editCourseFields.startDate}
                        onChange={(e) =>
                          setEditCourseFields({
                            ...editCourseFields,
                            startDate: e.target.value,
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Status</label>
                      <select
                        value={editCourseFields.status}
                        onChange={(e) =>
                          setEditCourseFields({
                            ...editCourseFields,
                            status: e.target.value,
                            completed: e.target.value === "complete",
                          })
                        }
                        className={inputCls}
                      >
                        <option value="ongoing">Ongoing</option>
                        <option value="complete">Complete</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Btn
                      variant="ghost"
                      onClick={() => setEditingCourseIndex(null)}
                    >
                      Cancel
                    </Btn>
                    <Btn
                      onClick={handleSaveEditedCourse}
                      className="flex-1 justify-center"
                    >
                      Save Changes
                    </Btn>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-400 mt-4">
                  Click the edit icon on any course →
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Trainer */}
      <Modal
        open={assignTrainerModalOpen && !!selectedStudentForTrainer}
        onClose={() => {
          setAssignTrainerModalOpen(false);
          setSelectedStudentForTrainer(null);
          setSelectedCourseForTrainer(null);
          setSelectedTrainer("");
        }}
        title="Assign Trainer"
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setAssignTrainerModalOpen(false);
                setSelectedStudentForTrainer(null);
                setSelectedCourseForTrainer(null);
                setSelectedTrainer("");
              }}
            >
              Cancel
            </Btn>
            <Btn
              onClick={handleAssignTrainerToCourse}
              disabled={!selectedCourseForTrainer || !selectedTrainer}
            >
              Assign Trainer
            </Btn>
          </>
        }
      >
        {selectedStudentForTrainer && (
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Student</label>
              <input
                readOnly
                className={inputCls + " bg-gray-50 cursor-not-allowed"}
                value={`${selectedStudentForTrainer.username} (${selectedStudentForTrainer.PrnNumber})`}
              />
            </div>
            <div>
              <label className={labelCls}>Course</label>
              <select
                value={
                  selectedCourseForTrainer
                    ? `${selectedCourseForTrainer.name}_${selectedCourseForTrainer.level}`
                    : ""
                }
                onChange={(e) => {
                  const [n, l] = e.target.value.split("_");
                  setSelectedCourseForTrainer(
                    selectedStudentForTrainer.courses.find(
                      (c) => (c.name || "") === n && (c.level || "") === l,
                    ) || null,
                  );
                }}
                className={inputCls}
              >
                <option value="">Select course</option>
                {selectedStudentForTrainer.courses.map((c, i) => (
                  <option key={i} value={`${c.name || ""}_${c.level || ""}`}>
                    {c.name}
                    {c.level ? ` (Level ${c.level})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Trainer</label>
              <select
                value={selectedTrainer}
                onChange={(e) => setSelectedTrainer(e.target.value)}
                className={inputCls}
              >
                <option value="">Select trainer</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name || t.username || t.email}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Page;
