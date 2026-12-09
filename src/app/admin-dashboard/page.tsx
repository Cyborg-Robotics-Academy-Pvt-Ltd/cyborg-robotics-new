"use client";
import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useDeferredValue,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase";
import { cachedFirestoreRead } from "@/lib/firestore-read-cache";
import {
  collection,
  getDocs,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { getAdminUserData } from "@/lib/admin-utils";
import Link from "next/link";
import Image from "next/image";
import {
  UserCog,
  GraduationCap,
  ClipboardCheck,
  UserRoundPlus,
  ArrowRight,
  Sparkles,
  RefreshCw,
  User,
  Shield,
  Search,
  TrendingUp,
  Users,
  BarChart3,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  CreditCard,
  Download,
  Clock3,
  CheckCircle2,
  CalendarRange,
  Filter as FilterIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Zap,
  ClipboardPlus,
} from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/lib/auth-context";
import { useTrialRegistrations } from "@/components/hooks/useTrialRegistrations";
import type { TrialRegistration } from "@/app/enquire-form/types";
import {
  LEAD_OUTCOME_OPTIONS,
  STATUS_OPTIONS,
} from "@/app/enquire-form/constants";
import { StudentTimelineStrip } from "@/components/trial-registrations/StudentTimelineStrip";
import {
  leadOutcomeLabel,
  statusLabel,
  statusStyle,
} from "@/app/enquire-form/utils";
import AuthLoadingSpinner from "@/components/AuthLoadingSpinner";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DashboardNotification from "@/components/admin/DashboardNotification";
import AdminDashboardHeader, {
  type DashboardTab,
} from "@/components/admin/AdminDashboardHeader";
import { DEFAULT_PROFILE_IMAGE } from "@/lib/profile-image-url";

// Theme configurations
const themes: Record<
  string,
  {
    name: string;
    background: string;
    cardBg: string;
    cardBorder: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    shadow: string;
    hoverShadow: string;
  }
> = {
  light: {
    name: "Light",
    background: "bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100",
    cardBg: "bg-white/70 backdrop-blur-sm",
    cardBorder: "border-white/20",
    textPrimary: "text-gray-900",
    textSecondary: "text-gray-600",
    textMuted: "text-gray-500",
    shadow: "shadow-lg",
    hoverShadow: "hover:shadow-2xl",
  },
  dark: {
    name: "Dark",
    background: "bg-gradient-to-br from-gray-900 via-gray-800 to-black",
    cardBg: "bg-gray-800/70 backdrop-blur-sm",
    cardBorder: "border-gray-700/50",
    textPrimary: "text-white",
    textSecondary: "text-gray-300",
    textMuted: "text-gray-400",
    shadow: "shadow-lg shadow-black/20",
    hoverShadow: "hover:shadow-2xl hover:shadow-black/30",
  },
  ocean: {
    name: "Ocean",
    background: "bg-gradient-to-br from-cyan-50 via-blue-50 to-indigo-100",
    cardBg: "bg-white/60 backdrop-blur-sm",
    cardBorder: "border-cyan-200/30",
    textPrimary: "text-gray-900",
    textSecondary: "text-gray-700",
    textMuted: "text-gray-500",
    shadow: "shadow-lg shadow-cyan-500/10",
    hoverShadow: "hover:shadow-2xl hover:shadow-cyan-500/20",
  },
  sunset: {
    name: "Sunset",
    background: "bg-gradient-to-br from-red-50 via-red-50 to-pink-100",
    cardBg: "bg-white/60 backdrop-blur-sm",
    cardBorder: "border-red-200/30",
    textPrimary: "text-gray-900",
    textSecondary: "text-gray-700",
    textMuted: "text-gray-500",
    shadow: "shadow-lg shadow-red-500/10",
    hoverShadow: "hover:shadow-2xl hover:shadow-red-500/20",
  },
  forest: {
    name: "Forest",
    background: "bg-gradient-to-br from-green-50 via-emerald-50 to-teal-100",
    cardBg: "bg-white/60 backdrop-blur-sm",
    cardBorder: "border-green-200/30",
    textPrimary: "text-gray-900",
    textSecondary: "text-gray-700",
    textMuted: "text-gray-500",
    shadow: "shadow-lg shadow-green-500/10",
    hoverShadow: "hover:shadow-2xl hover:shadow-green-500/20",
  },
  purple: {
    name: "Purple",
    background: "bg-gradient-to-br from-purple-50 via-violet-50 to-indigo-100",
    cardBg: "bg-white/60 backdrop-blur-sm",
    cardBorder: "border-purple-200/30",
    textPrimary: "text-gray-900",
    textSecondary: "text-gray-700",
    textMuted: "text-gray-500",
    shadow: "shadow-lg shadow-purple-500/10",
    hoverShadow: "hover:shadow-2xl hover:shadow-purple-500/20",
  },
};

// Chart data for analytics
const chartConfig = {
  enrollments: {
    label: "Enrollments",
    color: "#AB2F30",
  },
  courses: {
    label: "Courses",
    color: "#8B1A1B",
  },
  revenue: {
    label: "Revenue",
    color: "#059669",
  },
};

const SUCCESS_PAYMENT_STATUSES = new Set([
  "SUCCESS",
  "CHARGED",
  "CONFIRMED",
  "CASH_PAY",
]);
const PENDING_PAYMENT_STATUSES = new Set([
  "PENDING",
  "CREATED",
  "AUTHORIZED",
  "PENDING_VBV",
]);

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

const extractAmount = (value: unknown) => {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const cleaned = Number(value.replace(/[^0-9.-]+/g, ""));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }
  return 0;
};

const hasTrainerAssignment = (student: Record<string, any>) => {
  const hasValue = (value: unknown) =>
    typeof value === "string" ? value.trim().length > 0 : Boolean(value);

  if (hasValue(student.trainerId) || hasValue(student.trainerName)) {
    return true;
  }

  const courseTrainers = Array.isArray(student.courseTrainers)
    ? student.courseTrainers
    : [];
  if (
    courseTrainers.some(
      (courseTrainer: Record<string, any>) =>
        hasValue(courseTrainer?.trainerId) ||
        hasValue(courseTrainer?.trainerName),
    )
  ) {
    return true;
  }

  const courses = Array.isArray(student.courses) ? student.courses : [];
  return courses.some(
    (course: Record<string, any>) =>
      hasValue(course?.trainerId) || hasValue(course?.trainerName),
  );
};

const getStudentCreatedDate = (student: Record<string, any>) => {
  return getTimestampDate(
    student.createdAt ||
      student.dateOfJoining ||
      student.dateOfRegistration ||
      student.registrationDate,
  );
};

const getStudentCenter = (student: Record<string, any>) =>
  String(student.center || student.location || "").trim();

const getStudentCourses = (student: Record<string, any>) => {
  const courses = Array.isArray(student.courses) ? student.courses : [];
  return courses
    .map((course: any) =>
      typeof course === "string"
        ? course.trim()
        : String(course?.name || "").trim(),
    )
    .filter(Boolean);
};

const getStudentTrainer = (student: Record<string, any>) => {
  const directTrainer = String(student.trainerName || "").trim();
  if (directTrainer) return directTrainer;

  const courses = Array.isArray(student.courses) ? student.courses : [];
  const courseTrainer = courses.find((course: Record<string, any>) =>
    Boolean(String(course?.trainerName || "").trim()),
  );

  return String(courseTrainer?.trainerName || "").trim();
};

const getCourseIdentity = (value?: string, fallbackLevel?: string) => {
  const courseName = String(value || "").trim();
  const pipeMatch = courseName.match(/^(.+?)\|(\d+)$/);
  const suffixMatch = courseName.match(
    /^(.+?)\s+level\s+(beginner|intermediate|advanced|expert|\d+)$/i,
  );
  const levels: Record<string, string> = {
    beginner: "1",
    intermediate: "2",
    advanced: "3",
    expert: "4",
  };
  const rawLevel = pipeMatch?.[2] || suffixMatch?.[2] || fallbackLevel || "";
  const normalizedLevel = rawLevel.toLowerCase();

  return {
    name: (pipeMatch?.[1] || suffixMatch?.[1] || courseName)
      .trim()
      .toLowerCase(),
    level: levels[normalizedLevel] || normalizedLevel,
  };
};

type PredictionTrainerFilter =
  | { id: string; name: string }
  | "unassigned"
  | undefined;

const isPredictionCourseCompleted = (course: Record<string, any>) =>
  course.completed === true ||
  ["complete", "completed"].includes(
    String(course.status || "").trim().toLowerCase(),
  );

const getPredictionStudentStatus = (student: Record<string, any>, now: Date) => {
  const courses = Array.isArray(student.courses) ? student.courses : [];
  const normalizedCourses = courses.filter(
    (course: unknown) => course && typeof course === "object",
  ) as Array<Record<string, any>>;
  if (
    normalizedCourses.length > 0 &&
    normalizedCourses.every(isPredictionCourseCompleted)
  ) {
    return "Completed";
  }

  const latestClassDate = (Array.isArray(student.tasks) ? student.tasks : [])
    .map((task: Record<string, any>) => {
      const date = task?.dateTime ? new Date(task.dateTime) : null;
      return date && !Number.isNaN(date.getTime()) ? date : null;
    })
    .filter((date: Date | null): date is Date => date !== null)
    .sort((a: Date, b: Date) => b.getTime() - a.getTime())[0];

  if (!latestClassDate) return "Active";
  return now.getTime() - latestClassDate.getTime() >= 14 * 24 * 60 * 60 * 1000
    ? "Inactive"
    : "Active";
};

const PREDICTION_STUDENT_STATUS_STYLES: Record<string, string> = {
  Active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Inactive: "border-amber-200 bg-amber-50 text-amber-800",
  Completed: "border-slate-200 bg-slate-100 text-slate-700",
};

const getActiveStudentCourses = (
  student: Record<string, any>,
  trainer?: PredictionTrainerFilter,
) => {
  const normalizeTrainer = (value: unknown) =>
    String(value || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  if (trainer === "unassigned" && hasTrainerAssignment(student)) return [];

  const studentTrainerMatches =
    Boolean(
      trainer &&
    trainer !== "unassigned" &&
    (String(student.trainerId || "") === trainer.id ||
      normalizeTrainer(student.trainerName) === normalizeTrainer(trainer.name)),
    );

  return (Array.isArray(student.courses) ? student.courses : [])
    .map((course: unknown): Record<string, any> | null => {
      if (typeof course === "string") return { name: course };
      if (course && typeof course === "object") {
        return course as Record<string, any>;
      }
      return null;
    })
    .filter(
      (course): course is Record<string, any> =>
        course !== null &&
        !isPredictionCourseCompleted(course) &&
        (trainer === "unassigned"
          ? !course.trainerId && !course.trainerName
          : !trainer ||
          String(course.trainerId || "") === trainer.id ||
          normalizeTrainer(course.trainerName) === normalizeTrainer(trainer.name) ||
          (!course.trainerId && !course.trainerName && studentTrainerMatches)),
    );
};

const getStudentCompletedClassDates = (
  student: Record<string, any>,
  now: Date,
  trainer?: PredictionTrainerFilter,
): Date[] | null => {
  const activeCourses =
    trainer && trainer !== "unassigned"
      ? getActiveStudentCourses(student, trainer)
      : [];
  if (trainer && trainer !== "unassigned" && activeCourses.length === 0) {
    return null;
  }
  if (
    trainer === "unassigned" &&
    (hasTrainerAssignment(student) ||
      getActiveStudentCourses(student, trainer).length === 0)
  ) {
    return null;
  }

  const classDatesByDay = new Map<string, Date>();
  (Array.isArray(student.tasks) ? student.tasks : []).forEach((task: unknown) => {
    if (!task || typeof task !== "object") return;
    const classTask = task as Record<string, any>;
      if (String(classTask.status || "").trim().toLowerCase() !== "complete") {
        return;
      }
      const classDate = classTask.dateTime
        ? new Date(classTask.dateTime)
        : null;
      if (
        !classDate ||
        Number.isNaN(classDate.getTime()) ||
        classDate > now
      ) {
        return;
      }

      if (trainer && trainer !== "unassigned") {
        const taskCourse = getCourseIdentity(classTask.course);
        const matchesActiveCourse = activeCourses.some(
          (course: Record<string, any>) => {
            const courseIdentity = getCourseIdentity(
              course.name || course.courseName,
              course.level,
            );
            return (
              taskCourse.name === courseIdentity.name &&
              (!taskCourse.level ||
                !courseIdentity.level ||
                taskCourse.level === courseIdentity.level)
            );
          },
        );
        if (!matchesActiveCourse) return;
      }

      const dayKey = `${classDate.getFullYear()}-${classDate.getMonth()}-${classDate.getDate()}`;
      if (!classDatesByDay.has(dayKey)) classDatesByDay.set(dayKey, classDate);
  });

  return Array.from(classDatesByDay.values())
    .sort((a, b) => b.getTime() - a.getTime())
    .slice(0, 5);
};

const getStudentWeekdayPattern = (
  student: Record<string, any>,
  targetWeekday: number,
  now: Date,
  trainer?: PredictionTrainerFilter,
) => {
  const recentClassDates = getStudentCompletedClassDates(student, now, trainer);
  if (!recentClassDates) return null;
  const matchingDayCount = recentClassDates.filter(
    (date) => date.getDay() === targetWeekday,
  ).length;

  return matchingDayCount >= 3
    ? { matchingDayCount, sampleSize: recentClassDates.length }
    : null;
};

const getStudentWeekdayCounts = (classDates: Date[]) => {
  const weekdayCounts = new Map<number, number>();
  classDates.forEach((date) => {
    weekdayCounts.set(date.getDay(), (weekdayCounts.get(date.getDay()) || 0) + 1);
  });
  return weekdayCounts;
};

const countStudentsWithWeekdayPattern = (
  students: Array<Record<string, any>>,
  weekday: number,
  now: Date,
  trainer?: PredictionTrainerFilter,
) =>
  students.filter(
    (student) => getStudentWeekdayPattern(student, weekday, now, trainer) !== null,
  ).length;

const PREDICTION_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const getWeekdayName = (weekday: number) =>
  new Date(2024, 0, 7 + weekday).toLocaleDateString("en-IN", {
    weekday: "long",
  });

const toCourseSlug = (courseName?: string, level?: string) => {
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
};

const getStudentCourseDetailUrl = (student: Record<string, any>) => {
  const prnNumber = String(student.PrnNumber || student.prnNumber || "").trim();
  if (!prnNumber) return null;

  const courses = Array.isArray(student.courses) ? student.courses : [];
  const primaryCourse =
    courses.find(
      (course: Record<string, any>) =>
        course &&
        typeof course === "object" &&
        !isPredictionCourseCompleted(course),
    ) || courses[0];

  const courseName = String(
    typeof primaryCourse === "string"
      ? primaryCourse
      : primaryCourse?.name || primaryCourse?.courseName || "",
  ).trim();

  if (!courseName) return `/${prnNumber}`;

  const courseSlug = toCourseSlug(
    courseName,
    String(primaryCourse?.level || "").trim() || undefined,
  );

  return courseSlug ? `/${prnNumber}/${courseSlug}` : `/${prnNumber}`;
};

const getRangeMonths = (range: string) =>
  range === "3_months" ? 3 : range === "6_months" ? 6 : 12;

const getQuarterStart = (date: Date) =>
  new Date(date.getFullYear(), Math.floor(date.getMonth() / 3) * 3, 1);

const getTimestampDate = (value: unknown) => {
  if (!value) return null;

  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value === "string" || value instanceof Date) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
};

const getRegistrationCreatedDate = (registration: Record<string, any>) =>
  getTimestampDate(
    registration.createdAt ||
      registration.dateOfRegistration ||
      registration.registrationDate ||
      registration.dateOfJoining,
  );

const getPaymentCreatedDate = (payment: Record<string, any>) =>
  getTimestampDate(payment.registrationCreatedAt || payment.createdAt);

const getPaymentSuccessDate = (payment: Record<string, any>) =>
  getTimestampDate(payment.updatedAt || payment.createdAt);

const formatDateLabel = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

type CourseCategoryData = {
  name: string;
  fullName: string;
  value: number;
  color: string;
};

const getPredictionStudentName = (student: Record<string, unknown>) => {
  const displayName = student.displayName;
  return typeof displayName === "string" && displayName.trim()
    ? displayName
    : "Unnamed student";
};

const AdminDashboard = () => {
  const router = useRouter();
  const {
    registrations: leadTimelineRecords,
    loading: loadingLeadTimeline,
    totalCount: leadTimelineTotalCount,
    setRequireFullFeed: setLeadTimelineFullFeed,
  } = useTrialRegistrations({ page: 1, pageSize: 25 });
  const [isLoading, setIsLoading] = useState(true);
  const [activeDashboardTab, setActiveDashboardTab] =
    useState<DashboardTab>("Overview");
  const [adminName, setAdminName] = useState("");
  const [currentTheme] = useState("light");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCooldownSeconds, setRefreshCooldownSeconds] = useState(0);
  const studentsSnapshotPromiseRef = useRef<
    Promise<QuerySnapshot<DocumentData>> | null
  >(null);
  const { user, userRole, loading: authLoading } = useAuth();

  useEffect(() => {
    setLeadTimelineFullFeed(activeDashboardTab === "Leads");
  }, [activeDashboardTab, setLeadTimelineFullFeed]);

  // State for current date and time
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  // State for user profile image
  const [profileImage, setProfileImage] = useState<string | null>(
    DEFAULT_PROFILE_IMAGE,
  );
  // State for overview card data
  const [overviewData, setOverviewData] = useState({
    totalUsers: 0,
    totalCourses: 0,
    totalInstructors: 0,
    unassignedTrainerStudents: 0,
    activeStudents: 0,
    recentRegistrations: 0,
    weeklyEnrollments: 0,
    pendingApprovals: 0,
    totalRevenue: 0,
    pendingPayments: 0,
    conversionRate: 0,
    atRiskStudents: 0,
    monthlyGrowth: 0,
  });
  const [trainerSummaries, setTrainerSummaries] = useState<
    {
      id: string;
      name: string;
      image: string;
      studentCount: number;
      ongoingStudentCount: number;
    }[]
  >([]);
  const [trainerSearchQuery, setTrainerSearchQuery] = useState("");
  const trainerCarouselRef = useRef<HTMLDivElement | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [dayPredictionStudents, setDayPredictionStudents] = useState<
    Array<Record<string, any>>
  >([]);
  const [predictionWeekday, setPredictionWeekday] = useState(
    () => new Date().getDay(),
  );
  const [predictionTrainerId, setPredictionTrainerId] = useState("all");
  const [predictionStudentGroup, setPredictionStudentGroup] = useState<
    "regular" | "not_regular"
  >("regular");
  const [registrationRecords, setRegistrationRecords] = useState<any[]>([]);
  const [registrationRecordsLoaded, setRegistrationRecordsLoaded] =
    useState(false);
  const [loadingRegistrationRecords, setLoadingRegistrationRecords] =
    useState(false);
  const registrationRecordsPromiseRef = useRef<Promise<void> | null>(null);
  const [paymentRecords, setPaymentRecords] = useState<any[]>([]);

  // State for enrollment trends
  const [enrollmentTrendStudents, setEnrollmentTrendStudents] = useState<any[]>(
    [],
  );
  const [enrollmentTrends, setEnrollmentTrends] = useState<any[]>([]);
  const [selectedNewEnrollmentMonth, setSelectedNewEnrollmentMonth] =
    useState<string>(() =>
      new Date().toLocaleDateString("en-US", { month: "short" }),
    );
  const [selectedNewEnrollmentYear, setSelectedNewEnrollmentYear] =
    useState(() => new Date().getFullYear());
  const [newEnrollmentStudentPage, setNewEnrollmentStudentPage] = useState(1);
  const [loadingTrends, setLoadingTrends] = useState(true);
  const [enrollmentRangeFilter, setEnrollmentRangeFilter] =
    useState("12_months");
  const [enrollmentGranularityFilter, setEnrollmentGranularityFilter] =
    useState("monthly");
  const [enrollmentCenterFilter, setEnrollmentCenterFilter] = useState("");
  const [enrollmentCourseFilter, setEnrollmentCourseFilter] = useState("");
  const [enrollmentTrainerFilter, setEnrollmentTrainerFilter] = useState("");

  const newEnrollmentYears = useMemo(() => {
    const years = enrollmentTrendStudents
      .map((student) => getStudentCreatedDate(student)?.getFullYear())
      .filter((year): year is number => typeof year === "number");
    return Array.from(new Set([...years, new Date().getFullYear()])).sort(
      (a, b) => b - a,
    );
  }, [enrollmentTrendStudents]);

  const newEnrollmentMonthTrends = useMemo(() => {
    return Array.from({ length: 12 }, (_, monthIndex) => {
      const monthStart = new Date(selectedNewEnrollmentYear, monthIndex, 1);
      const monthEnd = new Date(
        selectedNewEnrollmentYear,
        monthIndex + 1,
        0,
        23,
        59,
        59,
        999,
      );
      const month = monthStart.toLocaleDateString("en-US", { month: "short" });
      const enrollments = enrollmentTrendStudents.filter((student) => {
        const createdDate = getStudentCreatedDate(student);
        return createdDate && createdDate >= monthStart && createdDate <= monthEnd;
      }).length;

      return {
        month,
        enrollments,
        periodStart: monthStart.toISOString(),
        periodEnd: monthEnd.toISOString(),
      };
    });
  }, [enrollmentTrendStudents, selectedNewEnrollmentYear]);

  useEffect(() => {
    if (
      newEnrollmentYears.length > 0 &&
      !newEnrollmentYears.includes(selectedNewEnrollmentYear)
    ) {
      setSelectedNewEnrollmentYear(newEnrollmentYears[0]);
      setNewEnrollmentStudentPage(1);
      return;
    }

    if (
      newEnrollmentMonthTrends.length > 0 &&
      !newEnrollmentMonthTrends.some(
        (trend) => trend.month === selectedNewEnrollmentMonth,
      )
    ) {
      setSelectedNewEnrollmentMonth(newEnrollmentMonthTrends[0].month);
      setNewEnrollmentStudentPage(1);
    }
  }, [
    newEnrollmentMonthTrends,
    newEnrollmentYears,
    selectedNewEnrollmentMonth,
    selectedNewEnrollmentYear,
  ]);
  const overviewLeadTimelineRecords = useMemo(
    () =>
      [...leadTimelineRecords]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5),
    [leadTimelineRecords],
  );

  // State for course category data
  const [courseCategoryData, setCourseCategoryData] = useState<
    CourseCategoryData[]
  >([]);
  const overviewCourseCategoryData = useMemo(() => {
    const rankedCourses = [...courseCategoryData]
      .filter((course) => course.fullName.trim().toLowerCase() !== "other")
      .sort((a, b) => b.value - a.value);
    const topCourses = rankedCourses.slice(0, 5);
    const otherCourseCount =
      courseCategoryData
        .filter((course) => course.fullName.trim().toLowerCase() === "other")
        .reduce((total, course) => total + course.value, 0) +
      rankedCourses
        .slice(5)
        .reduce((total, course) => total + course.value, 0);

    return otherCourseCount > 0
      ? [
          ...topCourses,
          {
            name: "Other",
            fullName: "Other",
            value: otherCourseCount,
            color: "#CBD5E1",
          },
        ]
      : topCourses;
  }, [courseCategoryData]);
  const totalCourseEnrollments = courseCategoryData.reduce(
    (total, course) => total + course.value,
    0,
  );
  const maxCourseCategoryValue = Math.max(
    ...overviewCourseCategoryData.map((course) => course.value),
    0,
  );
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [isGlobalSearchFocused, setIsGlobalSearchFocused] = useState(false);
  const deferredGlobalSearchQuery = useDeferredValue(globalSearchQuery);
  const globalSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Notification state
  const [notification, setNotification] = useState<{
    title: string;
    message: string;
    type: "info" | "success" | "warning";
  } | null>(null);

  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [revenuePopupOpen, setRevenuePopupOpen] = useState(false);
  const [selectedRevenuePoint, setSelectedRevenuePoint] = useState<{
    month: string;
    revenue: number;
  } | null>(null);
  const [selectedDrilldownPoint, setSelectedDrilldownPoint] = useState<{
    label: string;
    periodStart: string;
    periodEnd: string;
  } | null>(null);
  const openRevenueDetail = useCallback((payload?: Record<string, any>) => {
    if (!payload) return;
    setSelectedRevenuePoint({
      month: String(payload.month || "Selected period"),
      revenue: Number(payload.revenue) || 0,
    });
    setRevenuePopupOpen(true);
  }, []);
  const loadRegistrationRecords = useCallback(
    (force = false) => {
      if (registrationRecordsPromiseRef.current) {
        return registrationRecordsPromiseRef.current;
      }
      if (registrationRecordsLoaded && !force) return Promise.resolve();

      setLoadingRegistrationRecords(true);
      const request = cachedFirestoreRead(
        "admin:registrations",
        () => getDocs(collection(db, "registrations")),
        { force },
      )
        .then((snapshot) => {
          setRegistrationRecords(
            snapshot.docs.map((registrationDoc) => ({
              ...registrationDoc.data(),
              id: registrationDoc.id,
            })),
          );
          setRegistrationRecordsLoaded(true);
        })
        .catch((error) => {
          console.error("Error loading enrollment registrations:", error);
          throw error;
        })
        .finally(() => {
          registrationRecordsPromiseRef.current = null;
          setLoadingRegistrationRecords(false);
        });

      registrationRecordsPromiseRef.current = request;
      return request;
    },
    [registrationRecordsLoaded],
  );

  // Effect to trigger welcome notification once per session
  useEffect(() => {
    if (!isLoading && adminName) {
      const hasShownWelcome = sessionStorage.getItem("admin_welcome_shown");
      if (!hasShownWelcome) {
        setNotification({
          title: "Welcome Back!",
          message: `Hello ${adminName}, the dashboard is up to date with the latest registrations and payments.`,
          type: "success",
        });
        sessionStorage.setItem("admin_welcome_shown", "true");
      }
    }
  }, [isLoading, adminName]);

  const openEnrollmentDrilldown = useCallback(
    (payload?: Record<string, any>) => {
      if (!payload?.periodStart || !payload?.periodEnd) return;

      setSelectedDrilldownPoint({
        label: String(payload.month || "Selected period"),
        periodStart: String(payload.periodStart),
        periodEnd: String(payload.periodEnd),
      });
      setDrilldownOpen(true);
      if (!registrationRecordsLoaded) {
        void loadRegistrationRecords().catch(() => {
          setNotification({
            title: "Unable to load registration details",
            message: "Please try again or refresh the dashboard.",
            type: "warning",
          });
        });
      }
    },
    [loadRegistrationRecords, registrationRecordsLoaded],
  );

  const enrollmentCenterOptions = useMemo(() => {
    return Array.from(
      new Set(
        enrollmentTrendStudents
          .map((student) => getStudentCenter(student))
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [enrollmentTrendStudents]);

  const enrollmentCourseOptions = useMemo(() => {
    return Array.from(
      new Set(
        enrollmentTrendStudents.flatMap((student) =>
          getStudentCourses(student),
        ),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [enrollmentTrendStudents]);

  const enrollmentTrainerOptions = useMemo(() => {
    return Array.from(
      new Set(
        enrollmentTrendStudents
          .map((student) => getStudentTrainer(student))
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [enrollmentTrendStudents]);

  const globalSearchResults = useMemo(() => {
    const query = deferredGlobalSearchQuery.trim().toLowerCase();
    if (!query) {
      return { students: [], courses: [] };
    }

    const students = enrollmentTrendStudents
      .filter((student) => {
        const searchableText = [
          student.fullName,
          student.username,
          student.studentName,
          student.PrnNumber,
          getStudentCenter(student),
          getStudentTrainer(student),
          ...getStudentCourses(student),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(query);
      })
      .slice(0, 5)
      .map((student) => ({
        id:
          student.id ||
          student.PrnNumber ||
          student.username ||
          student.fullName,
        href: student.PrnNumber || student.prnNumber
          ? `/${encodeURIComponent(String(student.PrnNumber || student.prnNumber).trim())}`
          : null,
        label:
          student.fullName ||
          student.username ||
          student.studentName ||
          "Unnamed student",
        meta: [
          student.PrnNumber ? `PRN ${student.PrnNumber}` : null,
          getStudentCourses(student)[0] || null,
          getStudentCenter(student) || null,
        ]
          .filter(Boolean)
          .join(" • "),
      }));

    const courses = enrollmentCourseOptions
      .filter((course) => course.toLowerCase().includes(query))
      .slice(0, 5)
      .map((course) => ({
        id: course,
        label: course,
        meta: "Filter enrollment overview by this course",
      }));

    return { students, courses };
  }, [
    deferredGlobalSearchQuery,
    enrollmentCourseOptions,
    enrollmentTrendStudents,
  ]);

  const hasGlobalSearchResults =
    globalSearchResults.students.length > 0 ||
    globalSearchResults.courses.length > 0;

  const handleStudentSearchSelect = useCallback(
    (href?: string | null) => {
      setIsGlobalSearchFocused(false);
      if (!href) {
        router.push("/student-list");
        return;
      }
      router.push(href);
    },
    [router],
  );

  const handleCourseSearchSelect = useCallback((course: string) => {
    setGlobalSearchQuery(course);
    setEnrollmentCourseFilter(course);
    setIsGlobalSearchFocused(false);
    document.getElementById("enrollment-overview")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, []);

  useEffect(() => {
    if (!drilldownOpen) return;

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [drilldownOpen]);

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }

      event.preventDefault();
      globalSearchInputRef.current?.focus();
      setIsGlobalSearchFocused(true);
    };

    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  const getRevenueForPeriod = useCallback(
    (start: Date, end: Date) =>
      paymentRecords
        .filter((p) => {
          if (
            !SUCCESS_PAYMENT_STATUSES.has(String(p.status || "").toUpperCase())
          )
            return false;
          const d = getPaymentSuccessDate(p);
          return d && d >= start && d <= end;
        })
        .reduce((sum, p) => sum + extractAmount(p.amount), 0),
    [paymentRecords],
  );

  const filteredEnrollmentTrends = useMemo(() => {
    if (enrollmentTrendStudents.length === 0) {
      return enrollmentTrends;
    }

    const now = new Date();
    const rangeMonths = getRangeMonths(enrollmentRangeFilter);
    const eligibleStudents = enrollmentTrendStudents.filter((student) => {

      if (
        enrollmentCenterFilter &&
        getStudentCenter(student) !== enrollmentCenterFilter
      ) {
        return false;
      }

      if (
        enrollmentCourseFilter &&
        !getStudentCourses(student).includes(enrollmentCourseFilter)
      ) {
        return false;
      }

      if (
        enrollmentTrainerFilter &&
        getStudentTrainer(student) !== enrollmentTrainerFilter
      ) {
        return false;
      }

      return true;
    });

    const trends: any[] = [];

    if (enrollmentGranularityFilter === "daily") {
      const totalDays = rangeMonths * 30;

      for (let i = totalDays - 1; i >= 0; i--) {
        const dayStart = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - i,
        );
        dayStart.setHours(0, 0, 0, 0);

        const dayEnd = new Date(dayStart);
        dayEnd.setHours(23, 59, 59, 999);

        const enrollments = eligibleStudents.filter((student) => {
          const createdDate = getStudentCreatedDate(student);
          return (
            createdDate && createdDate >= dayStart && createdDate <= dayEnd
          );
        }).length;

        trends.push({
          month: dayStart.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          enrollments,
          courses: Math.max(10, Math.floor(enrollments * 0.3)),
          revenue: getRevenueForPeriod(dayStart, dayEnd),
          periodStart: dayStart.toISOString(),
          periodEnd: dayEnd.toISOString(),
        });
      }

      return trends;
    }

    if (enrollmentGranularityFilter === "weekly") {
      const totalWeeks = Math.ceil((rangeMonths * 30) / 7);
      const currentWeekStart = new Date(now);
      currentWeekStart.setHours(0, 0, 0, 0);
      currentWeekStart.setDate(
        currentWeekStart.getDate() - currentWeekStart.getDay(),
      );

      for (let i = totalWeeks - 1; i >= 0; i--) {
        const weekStart = new Date(currentWeekStart);
        weekStart.setDate(currentWeekStart.getDate() - i * 7);
        weekStart.setHours(0, 0, 0, 0);

        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);

        const enrollments = eligibleStudents.filter((student) => {
          const createdDate = getStudentCreatedDate(student);
          return (
            createdDate && createdDate >= weekStart && createdDate <= weekEnd
          );
        }).length;

        trends.push({
          month: `Wk ${weekStart.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}`,
          enrollments,
          courses: Math.max(10, Math.floor(enrollments * 0.3)),
          revenue: getRevenueForPeriod(weekStart, weekEnd),
          periodStart: weekStart.toISOString(),
          periodEnd: weekEnd.toISOString(),
        });
      }

      return trends;
    }

    if (enrollmentGranularityFilter === "quarterly") {
      const totalQuarters = Math.ceil(rangeMonths / 3);
      const currentQuarterStart = getQuarterStart(now);

      for (let i = totalQuarters - 1; i >= 0; i--) {
        const quarterStart = new Date(
          currentQuarterStart.getFullYear(),
          currentQuarterStart.getMonth() - i * 3,
          1,
        );
        const quarterEnd = new Date(
          quarterStart.getFullYear(),
          quarterStart.getMonth() + 3,
          0,
          23,
          59,
          59,
          999,
        );

        const enrollments = eligibleStudents.filter((student) => {
          const createdDate = getStudentCreatedDate(student);
          return (
            createdDate &&
            createdDate >= quarterStart &&
            createdDate <= quarterEnd
          );
        }).length;

        trends.push({
          month: `Q${Math.floor(quarterStart.getMonth() / 3) + 1} ${quarterStart.getFullYear()}`,
          enrollments,
          courses: Math.max(10, Math.floor(enrollments * 0.3)),
          revenue: getRevenueForPeriod(quarterStart, quarterEnd),
          periodStart: quarterStart.toISOString(),
          periodEnd: quarterEnd.toISOString(),
        });
      }

      return trends;
    }

    for (let i = rangeMonths - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const monthEnd = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0,
        23,
        59,
        59,
        999,
      );

      const enrollments = eligibleStudents.filter((student) => {
        const createdDate = getStudentCreatedDate(student);
        return (
          createdDate && createdDate >= monthStart && createdDate <= monthEnd
        );
      }).length;

      trends.push({
        month: date.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
        }),
        enrollments,
        courses: Math.max(10, Math.floor(enrollments * 0.3)),
        revenue: getRevenueForPeriod(monthStart, monthEnd),
        periodStart: monthStart.toISOString(),
        periodEnd: monthEnd.toISOString(),
      });
    }

    return trends;
  }, [
    enrollmentCenterFilter,
    enrollmentCourseFilter,
    enrollmentGranularityFilter,
    enrollmentRangeFilter,
    enrollmentTrainerFilter,
    enrollmentTrendStudents,
    enrollmentTrends,
    getRevenueForPeriod,
  ]);

  const drilldownDetails = useMemo(() => {
    if (!selectedDrilldownPoint) {
      return {
        students: [],
        registrations: [],
        pendingPayments: [],
        unassignedStudents: [],
      };
    }

    const periodStart = new Date(selectedDrilldownPoint.periodStart);
    const periodEnd = new Date(selectedDrilldownPoint.periodEnd);

    const matchesEnrollmentFilters = (student: Record<string, any>) => {
      if (
        enrollmentCenterFilter &&
        getStudentCenter(student) !== enrollmentCenterFilter
      ) {
        return false;
      }

      if (
        enrollmentCourseFilter &&
        !getStudentCourses(student).includes(enrollmentCourseFilter)
      ) {
        return false;
      }

      if (
        enrollmentTrainerFilter &&
        getStudentTrainer(student) !== enrollmentTrainerFilter
      ) {
        return false;
      }

      return true;
    };

    const students = enrollmentTrendStudents.filter((student) => {
      const createdDate = getStudentCreatedDate(student);
      return (
        createdDate &&
        createdDate >= periodStart &&
        createdDate <= periodEnd &&
        matchesEnrollmentFilters(student)
      );
    });

    const registrations = registrationRecords.filter((registration) => {
      const createdDate = getRegistrationCreatedDate(registration);
      if (
        !createdDate ||
        createdDate < periodStart ||
        createdDate > periodEnd
      ) {
        return false;
      }

      if (!enrollmentCourseFilter) return true;

      const courseName = String(
        registration.selectedCourseName ||
          registration.courseName ||
          registration.course ||
          "",
      ).trim();

      return courseName === enrollmentCourseFilter;
    });

    const pendingPayments = paymentRecords.filter((payment) => {
      const createdDate = getPaymentCreatedDate(payment);
      if (
        !createdDate ||
        createdDate < periodStart ||
        createdDate > periodEnd
      ) {
        return false;
      }

      if (
        !PENDING_PAYMENT_STATUSES.has(
          String(payment.status || "").toUpperCase(),
        )
      ) {
        return false;
      }

      if (!enrollmentCourseFilter) return true;

      const courseName = String(
        payment.courseName || payment.course?.name || "",
      ).trim();

      return courseName === enrollmentCourseFilter;
    });

    const unassignedStudents = students.filter(
      (student) => !hasTrainerAssignment(student),
    );

    return {
      students,
      registrations,
      pendingPayments,
      unassignedStudents,
    };
  }, [
    enrollmentCenterFilter,
    enrollmentCourseFilter,
    enrollmentTrainerFilter,
    enrollmentTrendStudents,
    paymentRecords,
    registrationRecords,
    selectedDrilldownPoint,
  ]);

  const drilldownContext = useMemo(() => {
    if (!selectedDrilldownPoint) return null;

    const activeFilters = [
      enrollmentCenterFilter
        ? `Center: ${enrollmentCenterFilter}`
        : "Center: All",
      enrollmentCourseFilter
        ? `Course: ${enrollmentCourseFilter}`
        : "Course: All",
      enrollmentTrainerFilter
        ? `Trainer: ${enrollmentTrainerFilter}`
        : "Trainer: All",
      `Range: ${enrollmentRangeFilter.replaceAll("_", " ")}`,
      `Granularity: ${enrollmentGranularityFilter}`,
    ];

    return {
      title: selectedDrilldownPoint.label,
      period:
        `${formatDateLabel(selectedDrilldownPoint.periodStart)} to ${formatDateLabel(selectedDrilldownPoint.periodEnd)}`.trim(),
      activeFilters,
    };
  }, [
    enrollmentCenterFilter,
    enrollmentCourseFilter,
    enrollmentGranularityFilter,
    enrollmentRangeFilter,
    enrollmentTrainerFilter,
    selectedDrilldownPoint,
  ]);

  useEffect(() => {
    if (authLoading) return;

    if (!user || userRole !== "admin") {
      router.push("/login");
      return;
    }

    const checkAdminAuth = async () => {
      try {
        // First try to get admin data using the new utility
        const adminData = await getAdminUserData(user.uid);

        if (!adminData) {
          // Redirect to a page where admin can be created or show an error
          router.push("/create-user");
          return;
        }

        const profileImage =
          adminData.profileimage ||
          adminData.imageUrls?.[0] ||
          adminData.imageUrl ||
          user.photoURL;
        setProfileImage(
          typeof profileImage === "string" ? profileImage : null,
        );

        // Determine admin name with fallback hierarchy
        let name = "Admin";
        if (adminData?.username && adminData.username.trim()) {
          name = adminData.username.trim();
        } else if (user.displayName && user.displayName.trim()) {
          name = user.displayName.trim();
        } else if (user.email) {
          // Extract name from email if available
          const emailName = user.email.split("@")[0];
          name = emailName.charAt(0).toUpperCase() + emailName.slice(1);
        }

        setAdminName(name);
        setIsLoading(false);
      } catch (error) {
        console.error("Error verifying admin status:", error);
        // Set a fallback name even on error
        setAdminName("Admin");
        setIsLoading(false);
        // Don't redirect on error, just show as admin
      }
    };

    checkAdminAuth();
  }, [user, userRole, authLoading, router]);

  // Update current date/time every minute
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 60000); // Update every minute

    // Clean up interval on component unmount
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (refreshCooldownSeconds <= 0) return;
    const timeout = setTimeout(() => {
      setRefreshCooldownSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timeout);
  }, [refreshCooldownSeconds]);

  // Function to fetch overview data
  const getStudentsSnapshot = useCallback(() => {
    if (!studentsSnapshotPromiseRef.current) {
      studentsSnapshotPromiseRef.current = cachedFirestoreRead(
        "admin:students",
        () => getDocs(collection(db, "students")),
      ).catch((error) => {
        studentsSnapshotPromiseRef.current = null;
        throw error;
      });
    }

    return studentsSnapshotPromiseRef.current;
  }, []);

  const fetchOverviewData = useCallback(async (force = false) => {
    try {
      setLoadingOverview(true);

      // Fetch actual data from Firebase using your collections
      const studentsSnapshot = await getStudentsSnapshot();
      setDayPredictionStudents(
        studentsSnapshot.docs.map((studentDoc) => {
          const student = studentDoc.data();
          return {
            ...student,
            id: studentDoc.id,
            displayName:
              student.fullName ||
              student.name ||
              student.username ||
              student.email?.split("@")[0] ||
              "Unnamed student",
          };
        }),
      );
      const [trainersSnapshot, paymentsSnapshot] = await Promise.all([
        cachedFirestoreRead(
          "admin:trainers",
          () => getDocs(collection(db, "trainers")),
          { force },
        ),
        cachedFirestoreRead(
          "admin:payments",
          () => getDocs(collection(db, "payments")),
          { force },
        ),
      ]);

      setTrainerSummaries(
        trainersSnapshot.docs.map((trainerDoc) => {
          const trainerData = trainerDoc.data();
          const name = String(
            trainerData.name ||
              trainerData.fullName ||
              trainerData.displayName ||
              trainerData.username ||
              trainerData.email ||
              "Unnamed trainer",
          ).trim();
          const normalizedTrainerName = name.toLowerCase();
          const imageValue =
            trainerData.profileimage ||
            trainerData.profileImage ||
            trainerData.imageUrls?.[0] ||
            trainerData.imageUrl;

          const studentCount = studentsSnapshot.docs.filter((studentDoc) => {
            const student = studentDoc.data();
            const assignments = [
              ...(Array.isArray(student.courseTrainers)
                ? student.courseTrainers
                : []),
              ...(Array.isArray(student.courses) ? student.courses : []),
            ];
            const hasMatchingAssignment = (assignment: Record<string, any>) =>
              String(assignment?.trainerId || "") === trainerDoc.id ||
              (String(assignment?.trainerName || "")
                .trim()
                .toLowerCase() === normalizedTrainerName &&
                normalizedTrainerName.length > 0);

            return (
              String(student.trainerId || "") === trainerDoc.id ||
              hasMatchingAssignment({
                trainerName: student.trainerName,
                trainerId: student.trainerId,
              }) ||
              assignments.some(hasMatchingAssignment)
            );
          }).length;

          const ongoingStudentCount = studentsSnapshot.docs.filter(
            (studentDoc) => {
              const student = studentDoc.data();
              const courses = Array.isArray(student.courses)
                ? student.courses
                : [];

              return courses.some((course: Record<string, any>) => {
                const assignedToTrainer =
                  String(course?.trainerId || "") === trainerDoc.id ||
                  (!course?.trainerId &&
                    String(course?.trainerName || "")
                      .trim()
                      .toLowerCase() === normalizedTrainerName &&
                    normalizedTrainerName.length > 0);
                const isCompleted =
                  course?.completed === true ||
                  String(course?.status || "")
                    .trim()
                    .toLowerCase() === "complete";

                return assignedToTrainer && !isCompleted;
              });
            },
          ).length;

          return {
            id: trainerDoc.id,
            name,
            image: typeof imageValue === "string" ? imageValue : "",
            studentCount,
            ongoingStudentCount,
          };
        }),
      );

      // Get courses from the static courses.ts file
      const coursesModule = await import("../../../utils/courses");
      const coursesList = coursesModule.default;
      const totalCoursesCount = coursesList.length;

      // Calculate active students
      const activeStudentsCount = studentsSnapshot.docs.filter((doc) => {
        const status = doc.data().status;
        return status === "active" || status === "Active";
      }).length;

      // Calculate recent registrations (last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const recentRegistrationsCount = studentsSnapshot.docs.filter((doc) => {
        const createdAt = doc.data().createdAt;
        if (!createdAt) return false;
        const createdDate = createdAt.toDate
          ? createdAt.toDate()
          : new Date(createdAt);
        return createdDate >= thirtyDaysAgo;
      }).length;

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const weeklyEnrollmentsCount = studentsSnapshot.docs.filter((doc) => {
        const createdAt = doc.data().createdAt;
        if (!createdAt) return false;
        const createdDate = createdAt.toDate
          ? createdAt.toDate()
          : new Date(createdAt);
        return createdDate >= sevenDaysAgo;
      }).length;

      // Calculate pending approvals (students without active status)
      const pendingApprovalsCount = studentsSnapshot.docs.filter((doc) => {
        const status = doc.data().status;
        return !status || (status !== "active" && status !== "Active");
      }).length;

      const atRiskStudentsCount = studentsSnapshot.docs.filter((doc) => {
        const status = String(doc.data().status || "").toLowerCase();
        return ["hold", "inactive", "paused", "pending"].includes(status);
      }).length;

      const successfulPayments = paymentsSnapshot.docs.filter((doc) =>
        SUCCESS_PAYMENT_STATUSES.has(
          String(doc.data().status || "").toUpperCase(),
        ),
      );

      setPaymentRecords(
        paymentsSnapshot.docs.map((doc) => ({
          ...doc.data(),
          id: doc.id,
        })),
      );
      const pendingPaymentsCount = paymentsSnapshot.docs.filter((doc) =>
        PENDING_PAYMENT_STATUSES.has(
          String(doc.data().status || "").toUpperCase(),
        ),
      ).length;

      const unassignedTrainerStudentsCount = studentsSnapshot.docs.filter(
        (doc) => !hasTrainerAssignment(doc.data() as Record<string, any>),
      ).length;

      const currentMonthStart = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1,
      );
      const currentMonthEnd = new Date(
        new Date().getFullYear(),
        new Date().getMonth() + 1,
        0,
        23,
        59,
        59,
        999,
      );

      const totalRevenue = successfulPayments
        .filter((doc) => {
          const paymentDate = getTimestampDate(
            doc.data().updatedAt || doc.data().createdAt,
          );
          return (
            paymentDate &&
            paymentDate >= currentMonthStart &&
            paymentDate <= currentMonthEnd
          );
        })
        .reduce((sum, doc) => sum + extractAmount(doc.data().amount), 0);

      const conversionRate =
        studentsSnapshot.size > 0
          ? Math.round((activeStudentsCount / studentsSnapshot.size) * 100)
          : 0;

      const monthlyGrowth = Math.round(
        (recentRegistrationsCount /
          Math.max(studentsSnapshot.size - recentRegistrationsCount, 1)) *
          100,
      );

      const overviewDataResult = {
        totalUsers: studentsSnapshot.size, // Students are considered users
        totalCourses: totalCoursesCount,
        totalInstructors: trainersSnapshot.size, // Trainers are the instructors
        unassignedTrainerStudents: unassignedTrainerStudentsCount,
        activeStudents: activeStudentsCount, // Count of students with active status
        recentRegistrations: recentRegistrationsCount,
        weeklyEnrollments: weeklyEnrollmentsCount,
        pendingApprovals: pendingApprovalsCount,
        totalRevenue,
        pendingPayments: pendingPaymentsCount,
        conversionRate,
        atRiskStudents: atRiskStudentsCount,
        monthlyGrowth: monthlyGrowth,
      };

      setOverviewData(overviewDataResult);
    } catch (error) {
      console.error("Error fetching overview data:", error);
      // Set default values in case of error
      setOverviewData({
        totalUsers: 0,
        totalCourses: 0,
        totalInstructors: 0,
        unassignedTrainerStudents: 0,
        activeStudents: 0,
        recentRegistrations: 0,
        weeklyEnrollments: 0,
        pendingApprovals: 0,
        totalRevenue: 0,
        pendingPayments: 0,
        conversionRate: 0,
        atRiskStudents: 0,
        monthlyGrowth: 0,
      });
      setPaymentRecords([]);
      setTrainerSummaries([]);
    } finally {
      setLoadingOverview(false);
    }
  }, [getStudentsSnapshot]);

  // Function to fetch enrollment trends
  const fetchEnrollmentTrends = useCallback(async () => {
    try {
      setLoadingTrends(true);

      // Get students and group by month
      const studentsSnapshot = await getStudentsSnapshot();
      const students: any[] = studentsSnapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));
      setEnrollmentTrendStudents(students);

      const trends: any[] = [];
      const now = new Date();

      for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
        const date = new Date(now.getFullYear(), monthIndex, 1);
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
        const monthEnd = new Date(
          date.getFullYear(),
          date.getMonth() + 1,
          0,
          23,
          59,
          59,
          999,
        );

        const enrollments = students.filter((student) => {
          const createdDate = getStudentCreatedDate(student);
          return createdDate && createdDate >= monthStart && createdDate <= monthEnd;
        }).length;

        trends.push({
          month: date.toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
          }),
          enrollments,
          courses: Math.max(10, Math.floor(enrollments * 0.3)),
          periodStart: monthStart.toISOString(),
          periodEnd: monthEnd.toISOString(),
        });
      }

      setEnrollmentTrends(trends);
    } catch (error) {
      console.error("Error fetching enrollment trends:", error);
      setEnrollmentTrendStudents([]);
      setEnrollmentTrends([]);
    } finally {
      setLoadingTrends(false);
    }
  }, [getStudentsSnapshot]);

  // Function to fetch course enrollment distribution based on unique students
  const fetchCourseCategories = useCallback(async () => {
    try {
      setLoadingCategories(true);

      // Get all students and their courses
      const studentsSnapshot = await getStudentsSnapshot();
      const students = studentsSnapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      }));

      // Import actual courses from courses.ts
      const coursesModule = await import("../../../utils/courses");
      const allCourses = coursesModule.default;

      const resolveCourseName = (courseName: string) => {
        const normalizedInput = courseName.toLowerCase().trim();

        const exactMatch = allCourses.find(
          (course) => course.toLowerCase().trim() === normalizedInput,
        );
        if (exactMatch) return exactMatch;

        const partialMatch = allCourses.find((course) => {
          const normalizedCourse = course.toLowerCase().trim();
          return (
            normalizedCourse.includes(normalizedInput) ||
            normalizedInput.includes(normalizedCourse)
          );
        });

        return partialMatch || courseName;
      };

      // Count each student only once per course
      const courseEnrollmentMap: Record<string, Set<string>> = {};

      // Color palette for courses
      const colors = [
        "#3b82f6",
        "#10b981",
        "#f59e0b",
        "#ef4444",
        "#8b5cf6",
        "#06b6d4",
        "#f97316",
        "#64748b",
        "#ec4899",
        "#14b8a6",
        "#f43f5e",
        "#8b5cf6",
        "#0ea5e9",
        "#f59e0b",
        "#84cc16",
        "#f97316",
        "#6366f1",
        "#10b981",
        "#f43f5e",
        "#06b6d4",
        "#f59e0b",
        "#8b5cf6",
        "#ec4899",
        "#14b8a6",
        "#64748b",
      ];

      // Process each student's courses
      students.forEach((student: any) => {
        const studentKey = String(
          student.PrnNumber || student.id || student.username || "",
        ).trim();
        if (!studentKey) return;

        const courses = student.courses || [];
        if (Array.isArray(courses)) {
          const seenCoursesForStudent = new Set<string>();

          courses.forEach((course: any) => {
            const courseName =
              typeof course === "string" ? course : course.name || "";
            if (!courseName) return;

            const resolvedCourse = resolveCourseName(courseName);

            if (seenCoursesForStudent.has(resolvedCourse)) {
              return;
            }

            seenCoursesForStudent.add(resolvedCourse);

            if (!courseEnrollmentMap[resolvedCourse]) {
              courseEnrollmentMap[resolvedCourse] = new Set();
            }

            courseEnrollmentMap[resolvedCourse].add(studentKey);
          });
        }
      });

      // Convert to chart format and filter out zero counts
      const rankedCourseData = Object.entries(courseEnrollmentMap)
        .filter(([_, studentIds]) => studentIds.size > 0)
        .map(([name, studentIds], index) => ({
          name: name.length > 20 ? name.substring(0, 17) + "..." : name,
          fullName: name,
          value: studentIds.size,
          color: name === "Other" ? "#64748b" : colors[index % colors.length],
        }))
        .sort((a, b) => b.value - a.value);

      // Ensure all entries have required properties
      const validatedCourseData = rankedCourseData.map((item) => ({
        ...item,
        name: item.name || "Unknown",
        fullName: item.fullName || item.name || "Unknown",
        value: item.value || 0,
        color: item.color || "#64748b",
      }));

      setCourseCategoryData(validatedCourseData);
    } catch (error) {
      console.error("Error fetching course categories:", error);
      setCourseCategoryData([]);
    } finally {
      setLoadingCategories(false);
    }
  }, [getStudentsSnapshot]);

  // Load all dynamic data on component mount
  useEffect(() => {
    if (!authLoading && !isLoading) {
      fetchOverviewData();
      fetchEnrollmentTrends();
      fetchCourseCategories();
    }
  }, [
    authLoading,
    isLoading,
    fetchOverviewData,
    fetchEnrollmentTrends,
    fetchCourseCategories,
  ]);

  // Overview cards data
  const overviewCards = [
    {
      title: "Active Students",
      value: overviewData.activeStudents,
      change: `+${overviewData.monthlyGrowth}%`,
      icon: Users,
      color: "red",
      gradient: "from-[#AB2F30] to-[#8B1A1B]",
      bgColor: "bg-red-50",
      iconBg: "bg-gradient-to-br from-red-100 to-red-200",
      textColor: "text-red-700",
      delay: 0.1,
      trend: "up",
      emphasis: "primary",
    },
    {
      title: "Monthly Revenue",
      value: formatCurrency(overviewData.totalRevenue),
      change: `${overviewData.pendingPayments} pending`,
      icon: DollarSign,
      color: "red",
      gradient: "from-[#991B1B] to-[#7F1D1D]",
      bgColor: "bg-red-50",
      iconBg: "bg-gradient-to-br from-red-100 to-red-200",
      textColor: "text-red-700",
      delay: 0.2,
      trend: "up",
      emphasis: "primary",
      helper: "Successful payments collected",
    },
    {
      title: "Pending Approvals",
      value: overviewData.pendingApprovals,
      change: "Awaiting review",
      icon: ClipboardCheck,
      color: "red",
      gradient: "from-[#B91C1C] to-[#991B1B]",
      bgColor: "bg-red-50",
      iconBg: "bg-gradient-to-br from-red-100 to-red-200",
      textColor: "text-red-700",
      delay: 0.3,
      trend: overviewData.pendingApprovals > 0 ? "down" : "up",
      helper: "New accounts blocked from activation",
    },
    {
      title: "Pending Payments",
      value: overviewData.pendingPayments,
      change:
        overviewData.pendingPayments > 0 ? "Needs follow-up" : "All clear",
      icon: CreditCard,
      color: "yellow",
      gradient: "from-yellow-500 to-red-500",
      bgColor: "bg-yellow-50",
      iconBg: "bg-gradient-to-br from-yellow-100 to-yellow-200",
      textColor: "text-yellow-600",
      delay: 0.6,
      trend: overviewData.pendingPayments > 0 ? "down" : "up",
      helper: "Open payment transactions",
    },
  ];

  const actionCenterItems = useMemo(
    () => [
      {
        title: "Review pending accounts",
        description: `${overviewData.pendingApprovals} approvals are waiting for admin action.`,
        href: "/admin-dashboard/access-control",
        icon: Clock3,
        cta: "Open approvals",
        tone:
          overviewData.pendingApprovals > 0
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-red-200 bg-red-50 text-red-700",
      },
      {
        title: "Follow up on open payments",
        description: `${overviewData.pendingPayments} payment records are still pending confirmation.`,
        href: "/admin-dashboard/payment-management",
        icon: CreditCard,
        cta: "Check payments",
        tone:
          overviewData.pendingPayments > 0
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-red-200 bg-red-50 text-red-700",
      },
      {
        title: "Assign new registrations",
        description: `${overviewData.weeklyEnrollments} new enrollments landed this week and may need course assignment.`,
        href: "/admin-dashboard/create-user",
        icon: UserRoundPlus,
        cta: "View new accounts",
        tone: "border-red-200 bg-red-50 text-red-700",
      },
    ],
    [
      overviewData.pendingApprovals,
      overviewData.pendingPayments,
      overviewData.weeklyEnrollments,
    ],
  );

  const selectedPredictionTrainer = trainerSummaries.find(
    (trainer) => trainer.id === predictionTrainerId,
  );
  const predictionTrainerFilter: PredictionTrainerFilter =
    predictionTrainerId === "unassigned"
      ? "unassigned"
      : selectedPredictionTrainer;

  const weekdayPredictionCounts = useMemo(
    () =>
      new Map(
        PREDICTION_WEEKDAYS.map((weekday) => [
          weekday,
          countStudentsWithWeekdayPattern(
            dayPredictionStudents,
            weekday,
            currentDateTime,
            predictionTrainerFilter,
          ),
        ]),
      ),
    [
      currentDateTime,
      dayPredictionStudents,
      predictionTrainerFilter,
    ],
  );

  const trainerPredictionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set(
      "all",
      countStudentsWithWeekdayPattern(
        dayPredictionStudents,
        predictionWeekday,
        currentDateTime,
      ),
    );
    counts.set(
      "unassigned",
      countStudentsWithWeekdayPattern(
        dayPredictionStudents,
        predictionWeekday,
        currentDateTime,
        "unassigned",
      ),
    );
    trainerSummaries.forEach((trainer) => {
      counts.set(
        trainer.id,
        countStudentsWithWeekdayPattern(
          dayPredictionStudents,
          predictionWeekday,
          currentDateTime,
          trainer,
        ),
      );
    });
    return counts;
  }, [currentDateTime, dayPredictionStudents, predictionWeekday, trainerSummaries]);

  const studentsLikelyOnSelectedWeekday = useMemo(
    () =>
      dayPredictionStudents
        .map((student) => ({
          student,
          pattern: getStudentWeekdayPattern(
            student,
            predictionWeekday,
            currentDateTime,
            predictionTrainerFilter,
          ),
        }))
        .filter(
          (
            entry,
          ): entry is {
            student: Record<string, any>;
            pattern: {
              matchingDayCount: number;
              sampleSize: number;
            };
          } => entry.pattern !== null,
        )
        .sort(
          (a, b) =>
            b.pattern.matchingDayCount - a.pattern.matchingDayCount ||
            String(a.student.displayName).localeCompare(
              String(b.student.displayName),
            ),
        ),
    [
      currentDateTime,
      dayPredictionStudents,
      predictionWeekday,
      predictionTrainerFilter,
    ],
  );

  const studentsWithoutSelectedWeekdayPattern = useMemo(
    () =>
      dayPredictionStudents
        .map((student) => {
          const classDates = getStudentCompletedClassDates(
            student,
            currentDateTime,
            predictionTrainerFilter,
          );
          if (!classDates || classDates.length === 0) return null;

          const weekdayCounts = getStudentWeekdayCounts(classDates);
          const matchingDayCount = weekdayCounts.get(predictionWeekday) || 0;
          if (matchingDayCount >= 3) return null;

          return {
            student,
            classDayCount: classDates.length,
            matchingDayCount,
          };
        })
        .filter(
          (
            entry,
          ): entry is {
            student: Record<string, any>;
            classDayCount: number;
            matchingDayCount: number;
          } => entry !== null,
        )
        .sort(
          (a, b) =>
            b.matchingDayCount - a.matchingDayCount ||
            b.classDayCount - a.classDayCount ||
            String(a.student.displayName).localeCompare(
              String(b.student.displayName),
            ),
        ),
    [
      currentDateTime,
      dayPredictionStudents,
      predictionTrainerFilter,
      predictionWeekday,
    ],
  );
  const saturdayAttendancePatterns = useMemo(
    () =>
      dayPredictionStudents
        .flatMap((student) => {
          const recentClassDates = getStudentCompletedClassDates(
            student,
            currentDateTime,
          );
          if (!recentClassDates?.length) return [];

          const matchingDayCount = recentClassDates.filter(
            (date) => date.getDay() === 6,
          ).length;

          return [
            {
              student,
              recentClassDates,
              matchingDayCount,
              isEligible:
                getStudentWeekdayPattern(student, 6, currentDateTime) !== null,
            },
          ];
        })
        .sort(
          (a, b) =>
            b.matchingDayCount - a.matchingDayCount ||
            b.recentClassDates.length - a.recentClassDates.length,
        ),
    [currentDateTime, dayPredictionStudents],
  );
  const saturdayEligibleStudentCount = saturdayAttendancePatterns.filter(
    (pattern) => pattern.isEligible,
  ).length;
  const topSaturdayAttendancePattern =
    saturdayAttendancePatterns.find((pattern) => pattern.isEligible) ??
    saturdayAttendancePatterns[0] ??
    null;

  const primaryQuickActions = [
    {
      title: "Register Student",
      href: "/admin-dashboard/registrations",
      icon: UserRoundPlus,
      primary: true,
    },
    {
      title: "Access Control",
      href: "/admin-dashboard/access-control",
      icon: Shield,
      primary: false,
    },
    {
      title: "Student Record",
      href: "/student-list",
      icon: GraduationCap,
      primary: false,
    },
  ];
  const moreQuickActions = [
    {
      title: "Assign Trainers",
      href: "/admin-dashboard/assign-trainer",
      icon: Users,
    },
    {
      title: "Create Multiple Accounts",
      href: "/admin-dashboard/create-user",
      icon: UserRoundPlus,
    },
    {
      title: "Trainer Student Records",
      href: "/admin-dashboard/trainer-students",
      icon: UserCog,
    },
  ];
  const theme = themes[currentTheme];

  if (authLoading || isLoading) {
    return <AuthLoadingSpinner />;
  }

  return (
    <>
      <main
        role="main"
        aria-label="Admin Dashboard"
        className={`min-h-[calc(100vh-6rem)] ${theme.background}`}
      >
        <div className="relative w-full max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          {/* Header Section */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mb-8"
          >
            <AdminDashboardHeader
              adminName={adminName}
              currentDateTime={currentDateTime}
              profileImage={profileImage}
              activeTab={activeDashboardTab}
              onTabChange={setActiveDashboardTab}
              searchControl={
                <>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    ref={globalSearchInputRef}
                    value={globalSearchQuery}
                    onChange={(event) => setGlobalSearchQuery(event.target.value)}
                    onFocus={() => setIsGlobalSearchFocused(true)}
                    onBlur={() => {
                      window.setTimeout(
                        () => setIsGlobalSearchFocused(false),
                        120,
                      );
                    }}
                    placeholder="Search students, courses..."
                    className="h-11 w-full rounded-xl border-slate-200 bg-white pl-10 pr-32 shadow-sm placeholder:text-slate-400 focus-visible:ring-[#8F2028]"
                    aria-label="Global search"
                    aria-keyshortcuts="Control+K Meta+K"
                  />
                  <div className="pointer-events-none absolute right-3 top-1/2 flex h-11 -translate-y-1/2 items-center text-slate-500">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide">
                      Ctrl + K
                    </span>
                  </div>
                  {globalSearchQuery ? (
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setGlobalSearchQuery("");
                        setIsGlobalSearchFocused(false);
                      }}
                      className="absolute right-[6.25rem] top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 transition hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F2028]"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}

                  {isGlobalSearchFocused && deferredGlobalSearchQuery.trim() ? (
                    <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                      {hasGlobalSearchResults ? (
                        <div className="p-2">
                          {globalSearchResults.students.length > 0 ? (
                            <div className="mb-2">
                              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                Students
                              </p>
                              {globalSearchResults.students.map((student) => (
                                <button
                                  key={student.id}
                                  type="button"
                                  onMouseDown={(event) =>
                                    event.preventDefault()
                                  }
                                  onClick={() =>
                                    handleStudentSearchSelect(student.href)
                                  }
                                  className="flex min-h-11 w-full items-start justify-between rounded-lg px-3 py-2 text-left transition hover:bg-red-50"
                                >
                                  <div>
                                    <p className="text-sm font-medium text-gray-900">
                                      {student.label}
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500">
                                      {student.meta || "Open course details"}
                                    </p>
                                  </div>
                                  <span className="text-xs font-medium text-red-700">
                                    Open
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}

                          {globalSearchResults.courses.length > 0 ? (
                            <div>
                              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                Courses
                              </p>
                              {globalSearchResults.courses.map((course) => (
                                <button
                                  key={course.id}
                                  type="button"
                                  onMouseDown={(event) =>
                                    event.preventDefault()
                                  }
                                  onClick={() =>
                                    handleCourseSearchSelect(course.label)
                                  }
                                  className="flex min-h-11 w-full items-start justify-between rounded-lg px-3 py-2 text-left transition hover:bg-red-50"
                                >
                                  <div>
                                    <p className="text-sm font-medium text-gray-900">
                                      {course.label}
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500">
                                      {course.meta}
                                    </p>
                                  </div>
                                  <span className="text-xs font-medium text-red-700">
                                    Filter
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="px-4 py-4 text-sm text-gray-500">
                          No matching students or courses found.
                        </div>
                      )}
                    </div>
                  ) : null}
                </>
              }
              exportAction={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-slate-700 shadow-sm hover:bg-slate-50"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Export
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Export Options</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>
                      <span>CSV Format</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <span>PDF Report</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <span>Share Link</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
              refreshAction={
                <Button
                  size="sm"
                  className="h-11 rounded-xl bg-[#8F2028] px-3 text-white hover:bg-[#741a21]"
                  onClick={async () => {
                    if (isRefreshing || refreshCooldownSeconds > 0) return;
                    setIsRefreshing(true);
                    setRefreshCooldownSeconds(30);
                    try {
                      studentsSnapshotPromiseRef.current = cachedFirestoreRead(
                        "admin:students",
                        () => getDocs(collection(db, "students")),
                        { force: true },
                      ).catch((error) => {
                        studentsSnapshotPromiseRef.current = null;
                        throw error;
                      });
                      await Promise.all([
                        fetchOverviewData(true),
                        fetchEnrollmentTrends(),
                        fetchCourseCategories(),
                        ...(registrationRecordsLoaded
                          ? [loadRegistrationRecords(true)]
                          : []),
                      ]);
                    } catch (error) {
                      console.error("Error refreshing dashboard:", error);
                      setNotification({
                        title: "Dashboard refresh failed",
                        message:
                          "Some details could not be refreshed. Please try again.",
                        type: "warning",
                      });
                    } finally {
                      setIsRefreshing(false);
                    }
                  }}
                  disabled={isRefreshing || refreshCooldownSeconds > 0}
                  aria-label={
                    refreshCooldownSeconds > 0
                      ? `Refresh dashboard, available in ${refreshCooldownSeconds} seconds`
                      : "Refresh dashboard"
                  }
                >
                  <RefreshCw
                    className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                  />
                  <span aria-live="polite">
                    {refreshCooldownSeconds > 0
                      ? `Refresh (${refreshCooldownSeconds}s)`
                      : "Refresh"}
                  </span>
                </Button>
              }
            />

            {activeDashboardTab === "Overview" && (
              <section
                aria-labelledby="quick-actions-title"
                className="mt-5 rounded-xl border border-rose-100 bg-[#FFF1F2] p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#8F2028] shadow-sm">
                      <Zap aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2
                        id="quick-actions-title"
                        className="font-semibold text-[#172033]"
                      >
                        Quick Actions
                      </h2>
                      <p className="text-sm text-slate-600">
                        Get things done faster
                      </p>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                    {primaryQuickActions.map((action) => {
                      const Icon = action.icon;

                      return (
                        <Link
                          key={action.title}
                          href={action.href}
                          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F2028] focus-visible:ring-offset-2 ${
                            action.primary
                              ? "border-[#8F2028] bg-[#8F2028] text-white shadow-sm hover:bg-[#741a21]"
                              : "border-rose-200 bg-white text-[#8F2028] hover:border-[#8F2028] hover:bg-rose-50"
                          }`}
                        >
                          <Icon aria-hidden="true" className="h-4 w-4" />
                          {action.title}
                          <ArrowRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                          />
                        </Link>
                      );
                    })}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-[#172033] transition-colors motion-reduce:transition-none hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F2028] focus-visible:ring-offset-2"
                        >
                          More
                          <ChevronDown
                            aria-hidden="true"
                            className="h-4 w-4 text-slate-500"
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-60 rounded-xl border-slate-200 bg-white p-2 text-slate-800 shadow-lg motion-reduce:animate-none motion-reduce:transition-none"
                      >
                        <DropdownMenuLabel className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          More actions
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-slate-100" />
                        {moreQuickActions.map((action) => {
                          const Icon = action.icon;

                          return (
                            <DropdownMenuItem key={action.title} asChild>
                              <Link
                                href={action.href}
                                prefetch={
                                  action.href === "/admin-dashboard/assign-trainer"
                                    ? false
                                    : undefined
                                }
                                className="min-h-11 cursor-pointer gap-2 rounded-lg px-3 text-sm text-slate-700 focus:bg-rose-50 focus:text-[#8F2028]"
                              >
                                <Icon
                                  aria-hidden="true"
                                  className="h-4 w-4"
                                />
                                {action.title}
                              </Link>
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </section>
            )}
          </motion.div>

          <div
            id="admin-dashboard-tab-panel"
            role="tabpanel"
            aria-labelledby={`dashboard-tab-${activeDashboardTab.toLowerCase()}`}
            tabIndex={0}
          >
          {activeDashboardTab === "Overview" && (
            <section className="mb-8" aria-labelledby="trainer-overview-title">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2
                    id="trainer-overview-title"
                    className="text-2xl font-bold tracking-tight text-gray-900"
                  >
                    Meet Our Trainers
                  </h2>
                  {!loadingOverview && (
                    <span className="inline-flex items-center rounded-full border border-red-100 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
                      {trainerSummaries.length}{" "}
                      {trainerSummaries.length === 1 ? "trainer" : "trainers"}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-gray-600">
                  Explore trainer profiles and their students.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    value={trainerSearchQuery}
                    onChange={(event) =>
                      setTrainerSearchQuery(event.target.value)
                    }
                    placeholder="Quick search trainers"
                    aria-label="Quick search trainers"
                    className="h-9 rounded-full border-red-100 bg-white pl-9 text-sm focus-visible:ring-red-200"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const carousel = trainerCarouselRef.current;
                    if (!carousel) return;
                    carousel.scrollBy({
                      left: -(carousel.clientWidth * 0.8),
                      behavior: "smooth",
                    });
                  }}
                  aria-label="Previous trainers"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-red-100 bg-white text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const carousel = trainerCarouselRef.current;
                    if (!carousel) return;
                    carousel.scrollBy({
                      left: carousel.clientWidth * 0.8,
                      behavior: "smooth",
                    });
                  }}
                  aria-label="Next trainers"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-red-100 bg-white text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <Link
                  href="/admin-dashboard/trainer-students"
                  className="text-sm font-semibold text-red-700 transition hover:text-red-900"
                >
                  View trainer records
                </Link>
              </div>
            </div>
            {loadingOverview ? (
              <div
                role="status"
                aria-live="polite"
                className="overflow-hidden py-2"
              >
                <div className="mb-5 flex items-center gap-3">
                  <RefreshCw className="h-4 w-4 animate-spin text-red-700" />
                  <div>
                    <p className="text-sm font-semibold text-gray-800">
                      Loading trainer data
                    </p>
                    <p className="text-xs text-gray-500">
                      Fetching trainer profiles and student counts
                    </p>
                  </div>
                </div>
                <div className="flex gap-8" aria-hidden="true">
                  {[0, 1, 2, 3].map((placeholder) => (
                    <div
                      key={placeholder}
                      className="flex w-36 shrink-0 flex-col items-center"
                    >
                      <div className="mb-3 h-20 w-20 animate-pulse rounded-full bg-red-100" />
                      <div className="h-4 w-24 animate-pulse rounded bg-gray-200" />
                      <div className="mt-2 h-3 w-16 animate-pulse rounded bg-gray-100" />
                    </div>
                  ))}
                </div>
              </div>
            ) : trainerSummaries.length > 0 ? (
              trainerSummaries.some((trainer) =>
                trainer.name
                  .toLowerCase()
                  .includes(trainerSearchQuery.trim().toLowerCase()),
              ) ? (
                <div
                  ref={trainerCarouselRef}
                  className="flex snap-x snap-mandatory gap-8 overflow-x-auto scroll-smooth pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label="Trainer carousel"
                >
                  {trainerSummaries
                    .filter((trainer) =>
                      trainer.name
                        .toLowerCase()
                        .includes(trainerSearchQuery.trim().toLowerCase()),
                    )
                    .map((trainer) => (
                      <Link
                        key={trainer.id}
                        href={`/admin-dashboard/trainer-students?trainerId=${encodeURIComponent(trainer.id)}`}
                        className="flex w-36 shrink-0 snap-start flex-col items-center text-center"
                        aria-label={`View ${trainer.name}'s students and courses`}
                      >
                        <Avatar className="mb-3 h-20 w-20 shrink-0 rounded-full border-2 border-red-100">
                          <AvatarImage
                            src={trainer.image}
                            alt={trainer.name}
                            className="rounded-full object-cover"
                          />
                          <AvatarFallback className="rounded-full bg-red-50 text-red-700">
                            {trainer.name
                              .split(/\s+/)
                              .map((part) => part[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 max-w-full">
                          <p className="truncate font-semibold text-gray-900">
                            {trainer.name}
                          </p>
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-sm text-red-800 ring-1 ring-inset ring-red-100">
                            <span className="text-base font-bold tabular-nums">
                              {trainer.studentCount}
                            </span>{" "}
                            {trainer.studentCount === 1
                              ? "student"
                              : "students"}
                          </p>
                          <div className="mt-2 space-y-1 text-xs text-gray-600">
                            <p>
                              Ongoing students:{" "}
                              <span className="font-semibold tabular-nums text-amber-700">
                                {trainer.ongoingStudentCount}
                              </span>
                            </p>
                          </div>
                        </div>
                      </Link>
                    ))}
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-gray-500">
                  No trainers match “{trainerSearchQuery.trim()}”.
                </p>
              )
            ) : (
              <div className="rounded-2xl border border-dashed border-red-200 bg-white/60 p-5 text-sm text-gray-500">
                No trainers to display yet.
              </div>
            )}
            </section>
          )}

          {/* Quick Stats Grid */}
          {activeDashboardTab === "Overview" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
              {overviewCards.map((card) => (
                <StatCard
                  key={card.title}
                  title={card.title}
                  value={card.value}
                  change={card.change}
                  icon={<card.icon className={`h-4 w-4 ${card.textColor}`} />}
                  trend={card.trend}
                  helper={card.helper}
                  emphasis={card.emphasis}
                />
              ))}
            </div>
          )}

          {(activeDashboardTab === "Overview" ||
            activeDashboardTab === "Enrollments") && (
            <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 mb-8">
            {activeDashboardTab === "Overview" && (
              <Card className="xl:col-span-1 border-0 bg-gradient-to-br from-[#6B1516] via-[#8B1A1B] to-[#AB2F30] text-white shadow-xl shadow-red-900/20">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-xl text-white">
                  <Sparkles className="h-5 w-5 " />
                  Action Center
                </CardTitle>
                <CardDescription className="text-red-100/85">
                  The highest-priority admin tasks from today&apos;s live data.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {actionCenterItems.map((item) => (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="block rounded-2xl border border-white/15 bg-white/10 p-4 transition hover:bg-white/15"
                  >
                    <div className="mb-3 flex items-start gap-3">
                      <div
                        className={`rounded-xl border px-2.5 py-2 ${item.tone}`}
                      >
                        <item.icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{item.title}</p>
                        <p className="mt-1 text-sm text-red-50/85">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-sm font-medium text-red-100">
                      <span>{item.cta}</span>
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </Link>
                ))}
              </CardContent>
              </Card>
            )}

            {/* Main Enrollment Chart */}
            <Card
              id="enrollment-overview"
              className="xl:col-span-3 bg-white/50 backdrop-blur-sm shadow-lg"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="space-y-1">
                  <CardTitle className="text-xl font-semibold">
                    Enrollment Overview
                  </CardTitle>
                  <CardDescription>
                    Live student registrations with flexible time filters and
                    drill-down insights
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-500">
                    Growth: {overviewData.monthlyGrowth}% and{" "}
                    {overviewData.weeklyEnrollments} this week
                  </span>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.1fr]">
                  <div className="rounded-2xl border border-red-100 bg-gradient-to-br from-red-50/80 to-white p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-700">
                        <CalendarRange className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Time Controls
                        </p>
                        <p className="text-xs text-gray-500">
                          Adjust the time window and aggregation view
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-medium text-gray-600">Range</span>
                        <div className="relative">
                          <select
                            value={enrollmentRangeFilter}
                            onChange={(e) =>
                              setEnrollmentRangeFilter(e.target.value)
                            }
                            className="h-8 w-full appearance-none rounded-md border border-red-200 bg-white px-2 pr-7 text-[11px] font-medium text-gray-800 shadow-sm outline-none transition hover:border-red-300 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            aria-label="Filter enrollment chart by time range"
                            title="Time range"
                          >
                            <option value="3_months">Last 3 months</option>
                            <option value="6_months">Last 6 months</option>
                            <option value="12_months">Last 12 months</option>
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        </div>
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-medium text-gray-600">
                          Granularity
                        </span>
                        <div className="relative">
                          <select
                            value={enrollmentGranularityFilter}
                            onChange={(e) =>
                              setEnrollmentGranularityFilter(e.target.value)
                            }
                            className="h-8 w-full appearance-none rounded-md border border-red-200 bg-white px-2 pr-7 text-[11px] font-medium text-gray-800 shadow-sm outline-none transition hover:border-red-300 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            aria-label="Filter enrollment chart by granularity"
                            title="Granularity"
                          >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="quarterly">Quarterly</option>
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-white/80 p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                        <FilterIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Filters
                        </p>
                        <p className="text-xs text-gray-500">
                          Narrow enrollments by center, course, or trainer
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-medium text-gray-600">
                          Center
                        </span>
                        <div className="relative">
                          <select
                            value={enrollmentCenterFilter}
                            onChange={(e) =>
                              setEnrollmentCenterFilter(e.target.value)
                            }
                            className="h-8 w-full appearance-none rounded-md border border-gray-200 bg-white px-2 pr-7 text-[11px] font-medium text-gray-800 shadow-sm outline-none transition hover:border-gray-300 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            aria-label="Filter enrollment chart by center"
                            title={enrollmentCenterFilter || "All centers"}
                          >
                            <option value="">All centers</option>
                            {enrollmentCenterOptions.map((center) => (
                              <option key={center} value={center}>
                                {center}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        </div>
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-medium text-gray-600">
                          Course
                        </span>
                        <div className="relative">
                          <select
                            value={enrollmentCourseFilter}
                            onChange={(e) =>
                              setEnrollmentCourseFilter(e.target.value)
                            }
                            className="h-8 w-full appearance-none rounded-md border border-gray-200 bg-white px-2 pr-7 text-[11px] font-medium text-gray-800 shadow-sm outline-none transition hover:border-gray-300 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            aria-label="Filter enrollment chart by course"
                            title={enrollmentCourseFilter || "All courses"}
                          >
                            <option value="">All courses</option>
                            {enrollmentCourseOptions.map((course) => (
                              <option key={course} value={course}>
                                {course}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        </div>
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-medium text-gray-600">
                          Trainer
                        </span>
                        <div className="relative">
                          <select
                            value={enrollmentTrainerFilter}
                            onChange={(e) =>
                              setEnrollmentTrainerFilter(e.target.value)
                            }
                            className="h-8 w-full appearance-none rounded-md border border-gray-200 bg-white px-2 pr-7 text-[11px] font-medium text-gray-800 shadow-sm outline-none transition hover:border-gray-300 focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            aria-label="Filter enrollment chart by trainer"
                            title={enrollmentTrainerFilter || "All trainers"}
                          >
                            <option value="">All trainers</option>
                            {enrollmentTrainerOptions.map((trainer) => (
                              <option key={trainer} value={trainer}>
                                {trainer}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
                <ChartContainer
                  config={chartConfig}
                  className="h-[350px] w-full"
                >
                  <AreaChart
                    data={filteredEnrollmentTrends}
                  >
                    <defs>
                      <linearGradient
                        id="colorEnrollments"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#AB2F30"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="#AB2F30"
                          stopOpacity={0}
                        />
                      </linearGradient>
                      <linearGradient
                        id="colorRevenue"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#059669"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="#059669"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      className="stroke-muted/30"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      label={{
                        value: "Month",
                        position: "insideBottom",
                        offset: -5,
                      }}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "currentColor",
                        opacity: 0.5,
                        fontSize: 12,
                      }}
                      dy={10}
                    />
                    <YAxis
                      yAxisId="enrollments"
                      label={{
                        value: "Enrollments",
                        angle: -90,
                        position: "insideLeft",
                      }}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "currentColor",
                        opacity: 0.5,
                        fontSize: 12,
                      }}
                    />
                    <YAxis
                      yAxisId="revenue"
                      orientation="right"
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fill: "currentColor",
                        opacity: 0.5,
                        fontSize: 12,
                      }}
                      tickFormatter={(v) => formatCurrency(v)}
                    />
                    <ChartTooltip
                      content={<ChartTooltipContent indicator="line" />}
                    />
                    <Area
                      type="monotone"
                      yAxisId="enrollments"
                      dataKey="enrollments"
                      stroke="#AB2F30"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorEnrollments)"
                      activeDot={(props: any) => (
                        <circle
                          cx={props.cx}
                          cy={props.cy}
                          r={6}
                          fill="#AB2F30"
                          stroke="#ffffff"
                          strokeWidth={2}
                          style={{ cursor: "pointer" }}
                          onClick={() => openEnrollmentDrilldown(props.payload)}
                        />
                      )}
                      dot={(props: any) => (
                        <circle
                          key={`dot-${props.index || props.cx}-${props.cy}`}
                          cx={props.cx}
                          cy={props.cy}
                          r={4}
                          fill="#AB2F30"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          style={{ cursor: "pointer" }}
                          onClick={() => openEnrollmentDrilldown(props.payload)}
                        />
                      )}
                    />
                    <Area
                      type="monotone"
                      yAxisId="revenue"
                      dataKey="revenue"
                      stroke="#059669"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorRevenue)"
                      activeDot={(props: any) => (
                        <circle
                          cx={props.cx}
                          cy={props.cy}
                          r={6}
                          fill="#059669"
                          stroke="#ffffff"
                          strokeWidth={2}
                          style={{ cursor: "pointer" }}
                          onClick={() => openRevenueDetail(props.payload)}
                        />
                      )}
                      dot={(props: any) => (
                        <circle
                          key={`revenue-dot-${props.index || props.cx}-${props.cy}`}
                          cx={props.cx}
                          cy={props.cy}
                          r={4}
                          fill="#059669"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          style={{ cursor: "pointer" }}
                          onClick={() => openRevenueDetail(props.payload)}
                        />
                      )}
                    />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
              <CardFooter className="flex-col items-start gap-2 text-sm pt-4">
                <div className="flex gap-2 font-medium leading-none">
                  Trending up by {overviewData.monthlyGrowth}% this month{" "}
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div className="leading-none text-muted-foreground">
                  Click any red point for enrollment details, or any green point
                  for revenue collected that period.
                </div>
                <div className="leading-none text-muted-foreground">
                  Showing total enrollments across{" "}
                  {filteredEnrollmentTrends.length || 7}{" "}
                  {enrollmentGranularityFilter === "daily"
                    ? "days"
                    : enrollmentGranularityFilter === "weekly"
                      ? "weeks"
                      : enrollmentGranularityFilter === "quarterly"
                        ? "quarters"
                        : "months"}
                </div>
              </CardFooter>
            </Card>

            {/* Students by Course */}
            {activeDashboardTab === "Enrollments" && (
              <Card className="bg-white/50 backdrop-blur-sm shadow-lg xl:h-[780px] xl:flex xl:flex-col">
              <CardHeader>
                <CardTitle>Students by Course</CardTitle>
                <CardDescription>
                  Unique student enrollments by course are shown here
                </CardDescription>
              </CardHeader>
              <CardContent className="flex min-h-0 flex-1 flex-col items-center">
                {loadingCategories ? (
                  <div className="flex items-center justify-center h-64 w-full">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-700"></div>
                  </div>
                ) : courseCategoryData.length === 0 ? (
                  <div className="flex h-64 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white/60 px-6 text-center">
                    <p className="text-sm font-medium text-gray-900">
                      No course enrollment data yet
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Add student course records to populate this chart.
                    </p>
                  </div>
                ) : (
                  <>
                    <ChartContainer
                      config={chartConfig}
                      className="h-[250px] w-full"
                    >
                      <PieChart>
                        <Pie
                          data={courseCategoryData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {courseCategoryData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <ChartTooltip
                          content={
                            <ChartTooltipContent
                              hideLabel
                              formatter={(value, name, props) => {
                                const entry =
                                  courseCategoryData[props.payload?.index];
                                if (!entry) return [`${value} students`, name];
                                return [
                                  `${value} students`,
                                  entry.fullName || entry.name,
                                ];
                              }}
                            />
                          }
                        />
                      </PieChart>
                    </ChartContainer>
                    <p className="mt-4 text-xs text-gray-700">
                      Based on {overviewData.totalUsers} total students,{" "}
                      {overviewData.totalCourses} available courses, and{" "}
                      <span className="font-semibold">
                        {overviewData.unassignedTrainerStudents} unassigned
                        trainer student
                        {overviewData.unassignedTrainerStudents !== 1
                          ? "s"
                          : ""}
                        .
                      </span>
                    </p>
                    <div className="styled-scrollbar mt-6 w-full flex-1 min-h-0 space-y-3 overflow-y-auto pr-1">
                      {courseCategoryData.map((item) => (
                        <div
                          key={item.name}
                          className="rounded-xl border border-gray-200/80 bg-white/80 p-3 shadow-sm transition-all hover:border-red-200 hover:shadow-md"
                          title={item.fullName || item.name}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className="mt-1 h-3 w-3 flex-shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-4">
                                <span
                                  className="text-sm font-semibold leading-snug text-gray-900 break-words"
                                  title={item.fullName || item.name}
                                >
                                  {item.fullName || item.name}
                                </span>
                                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
                                  {courseCategoryData.length > 0
                                    ? Math.round(
                                        (item.value /
                                          courseCategoryData.reduce(
                                            (sum, cat) => sum + cat.value,
                                            0,
                                          )) *
                                          100,
                                      )
                                    : 0}
                                  %
                                </span>
                              </div>
                              <div className="mt-1 flex items-end justify-between gap-3">
                                <span className="text-base font-bold text-gray-900">
                                  {item.value}
                                </span>
                                <span className="text-xs text-gray-500">
                                  student{item.value !== 1 ? "s" : ""}
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${
                                      courseCategoryData.length > 0
                                        ? Math.round(
                                            (item.value /
                                              courseCategoryData.reduce(
                                                (sum, cat) => sum + cat.value,
                                                0,
                                              )) *
                                              100,
                                          )
                                        : 0
                                    }%`,
                                    backgroundColor: item.color,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
              </Card>
            )}
          </div>
          )}
          {activeDashboardTab === "Leads" && (
            <AdminLeadTimelineSection
              registrations={leadTimelineRecords}
              loading={loadingLeadTimeline}
            />
          )}
          {activeDashboardTab === "Attendance" && (
            <section
              aria-labelledby="admin-day-prediction-title"
              className="mb-8"
            >
            <Card className="border border-red-100 bg-white/85 shadow-lg">
              <CardHeader className="pb-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-800">
                    <CalendarRange className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle
                      id="admin-day-prediction-title"
                      className="text-lg text-gray-900"
                    >
                      Students who may come on {getWeekdayName(predictionWeekday)}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Based on each student&apos;s last five distinct completed
                      class days. This is an estimate.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div
                  className="mb-4 flex flex-wrap gap-2"
                  role="group"
                  aria-label="Filter predicted students by weekday"
                >
                  {PREDICTION_WEEKDAYS.map((weekday) => (
                    <Button
                      key={weekday}
                      type="button"
                      size="sm"
                      variant={
                        predictionWeekday === weekday ? "default" : "outline"
                      }
                      aria-pressed={predictionWeekday === weekday}
                      onClick={() => {
                        setPredictionWeekday(weekday);
                        setPredictionStudentGroup("regular");
                      }}
                      className={
                        predictionWeekday === weekday
                          ? "rounded-full bg-red-800 text-white hover:bg-red-900"
                          : "rounded-full border-red-200 text-red-800"
                      }
                    >
                      {getWeekdayName(weekday)}{" "}
                      <span
                        className={`ml-1 inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          predictionWeekday === weekday
                            ? "bg-white/20 text-white"
                            : "bg-red-50 text-red-800"
                        }`}
                      >
                        {weekdayPredictionCounts.get(weekday) || 0}
                      </span>
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      predictionStudentGroup === "not_regular"
                        ? "default"
                        : "outline"
                    }
                    aria-pressed={predictionStudentGroup === "not_regular"}
                    onClick={() => setPredictionStudentGroup("not_regular")}
                    className={
                      predictionStudentGroup === "not_regular"
                        ? "ml-2 rounded-full bg-slate-700 text-white hover:bg-slate-800"
                        : "ml-2 rounded-full border-slate-300 text-slate-700"
                    }
                  >
                    Not regular{" "}
                    <span className="ml-1 inline-flex min-w-5 justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                      {studentsWithoutSelectedWeekdayPattern.length}
                    </span>
                  </Button>
                  <div className="ml-1 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-1.5 pl-3 shadow-sm">
                    <label
                      htmlFor="prediction-trainer-filter"
                      className="whitespace-nowrap text-xs font-semibold text-indigo-800"
                    >
                      Trainer
                    </label>
                    <select
                      id="prediction-trainer-filter"
                      value={predictionTrainerId}
                      onChange={(event) =>
                        setPredictionTrainerId(event.target.value)
                      }
                      className="h-8 min-w-40 rounded-lg border border-indigo-200 bg-white px-3 text-sm font-medium text-indigo-900 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200"
                    >
                      <option value="all">
                        All trainers ({trainerPredictionCounts.get("all") || 0})
                      </option>
                      <option value="unassigned">
                        Unassigned ({trainerPredictionCounts.get("unassigned") || 0})
                      </option>
                      {trainerSummaries.map((trainer) => (
                        <option key={trainer.id} value={trainer.id}>
                          {trainer.name} (
                          {trainerPredictionCounts.get(trainer.id) || 0})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p
                  className="mb-3 text-sm font-semibold text-gray-700"
                  aria-live="polite"
                >
                  {predictionStudentGroup === "regular"
                    ? studentsLikelyOnSelectedWeekday.length
                    : studentsWithoutSelectedWeekdayPattern.length}{" "}
                  {(
                    predictionStudentGroup === "regular"
                      ? studentsLikelyOnSelectedWeekday.length
                      : studentsWithoutSelectedWeekdayPattern.length
                  ) === 1
                    ? "student"
                    : "students"}{" "}
                  {predictionStudentGroup === "regular"
                    ? `regular on ${getWeekdayName(predictionWeekday)}`
                    : `not regular on ${getWeekdayName(predictionWeekday)}`}{" "}
                  out of {dayPredictionStudents.length} student records
                  {" · "}
                  {getWeekdayName(predictionWeekday)}
                  {predictionTrainerId !== "all"
                    ? ` · ${
                        predictionTrainerId === "unassigned"
                          ? "Unassigned"
                          : selectedPredictionTrainer?.name || "Selected trainer"
                      }`
                    : ""}
                </p>

                <div
                  hidden={predictionStudentGroup !== "regular"}
                  aria-label="Regular students"
                >
                {loadingOverview ? (
                  <p className="py-6 text-center text-sm text-gray-500">
                    Loading student class history...
                  </p>
                ) : studentsLikelyOnSelectedWeekday.length > 0 ? (
                  <ul className="max-h-[26rem] divide-y divide-gray-100 overflow-y-auto pr-2">
                    {studentsLikelyOnSelectedWeekday.map(
                      ({ student, pattern }) => {
                        const activeCourses = getActiveStudentCourses(
                          student,
                          predictionTrainerFilter,
                        );
                        const trainerNames = Array.from(
                          new Set(
                            activeCourses
                              .map((course) =>
                                String(course.trainerName || "").trim(),
                              )
                              .filter(Boolean),
                          ),
                        );
                        const trainerName =
                          (predictionTrainerFilter === "unassigned"
                            ? "Unassigned"
                            : predictionTrainerFilter?.name) ||
                          trainerNames.join(", ") ||
                          getStudentTrainer(student) ||
                          "Unassigned";
                        const studentDetailsHref =
                          getStudentCourseDetailUrl(student);
                        const studentStatus = getPredictionStudentStatus(
                          student,
                          currentDateTime,
                        );

                        return (
                          <li
                            key={student.id}
                            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {studentDetailsHref ? (
                                  <Link
                                    href={studentDetailsHref}
                                    prefetch={false}
                                    className="truncate text-left font-semibold text-red-800 hover:text-red-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                                    aria-label={`View course details for ${student.displayName}`}
                                  >
                                    {student.displayName}
                                  </Link>
                                ) : (
                                  <p className="truncate font-semibold text-gray-900">
                                    {student.displayName}
                                  </p>
                                )}
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PREDICTION_STUDENT_STATUS_STYLES[studentStatus]}`}
                                >
                                  {studentStatus}
                                </span>
                              </div>
                              {activeCourses.some(
                                (course) => course.name || course.courseName,
                              ) ? (
                                <p className="truncate text-sm text-gray-600">
                                  {activeCourses
                                    .map(
                                      (course) =>
                                        course.name ||
                                        course.courseName ||
                                        "",
                                    )
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              ) : null}
                              <p className="mt-1 text-sm">
                                <span className="text-gray-500">Trainer: </span>
                                <span className="font-semibold text-red-800">
                                  {trainerName}
                                </span>
                              </p>
                            </div>
                            <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                              {pattern.matchingDayCount} of {pattern.sampleSize}{" "}
                              recent class days
                            </span>
                          </li>
                        );
                      },
                    )}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500">
                    No students have a regular {getWeekdayName(predictionWeekday)}{" "}
                    pattern in their recent class history.
                  </p>
                )}
                </div>

                <div
                  hidden={predictionStudentGroup !== "not_regular"}
                  aria-label={`Students not regular on ${getWeekdayName(predictionWeekday)}`}
                >
                  {loadingOverview ? (
                    <p className="py-4 text-center text-sm text-gray-500">
                      Loading student class history...
                    </p>
                  ) : studentsWithoutSelectedWeekdayPattern.length > 0 ? (
                    <ul className="max-h-[22rem] divide-y divide-gray-100 overflow-y-auto pr-2">
                      {studentsWithoutSelectedWeekdayPattern.map(
                        ({
                          student,
                          classDayCount,
                          matchingDayCount,
                        }) => {
                          const activeCourses = getActiveStudentCourses(
                            student,
                            predictionTrainerFilter,
                          );
                          const trainerNames = Array.from(
                            new Set(
                              activeCourses
                                .map((course) =>
                                  String(course.trainerName || "").trim(),
                                )
                                .filter(Boolean),
                            ),
                          );
                          const trainerName =
                            (predictionTrainerFilter === "unassigned"
                              ? "Unassigned"
                              : predictionTrainerFilter?.name) ||
                            trainerNames.join(", ") ||
                            getStudentTrainer(student) ||
                            "Unassigned";
                          const studentDetailsHref =
                            getStudentCourseDetailUrl(student);
                          const studentStatus = getPredictionStudentStatus(
                            student,
                            currentDateTime,
                          );

                          return (
                            <li
                              key={student.id}
                              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {studentDetailsHref ? (
                                    <Link
                                      href={studentDetailsHref}
                                      prefetch={false}
                                      className="truncate text-left font-medium text-red-800 hover:text-red-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                                      aria-label={`View course details for ${student.displayName}`}
                                    >
                                      {student.displayName}
                                    </Link>
                                  ) : (
                                    <p className="truncate font-medium text-gray-900">
                                      {student.displayName}
                                    </p>
                                  )}
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PREDICTION_STUDENT_STATUS_STYLES[studentStatus]}`}
                                  >
                                    {studentStatus}
                                  </span>
                                </div>
                                {activeCourses.some(
                                  (course) => course.name || course.courseName,
                                ) ? (
                                  <p className="truncate text-sm text-gray-600">
                                    {activeCourses
                                      .map(
                                        (course) =>
                                          course.name ||
                                          course.courseName ||
                                          "",
                                      )
                                      .filter(Boolean)
                                      .join(", ")}
                                  </p>
                                ) : null}
                                <p className="mt-1 text-sm">
                                  <span className="text-gray-500">
                                    Trainer:{" "}
                                  </span>
                                  <span className="font-semibold text-red-800">
                                    {trainerName}
                                  </span>
                                </p>
                              </div>
                              <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700">
                                {classDayCount < 5
                                  ? `Not regular · ${matchingDayCount} of ${classDayCount} recent days`
                                  : `${matchingDayCount} of 5 recent days`}
                              </span>
                            </li>
                          );
                        },
                      )}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed border-gray-300 px-4 py-5 text-center text-sm text-gray-500">
                      No students with five class days but without a regular{" "}
                      {getWeekdayName(predictionWeekday)} pattern match this
                      filter.
                    </p>
                  )}
                </div>

              </CardContent>
            </Card>
            </section>
          )}

        

          {/* Newly Enrolled Students by Month */}
          {activeDashboardTab === "Enrollments" && (
            <Card className="mb-8 bg-white/50 backdrop-blur-sm shadow-lg">
            <CardHeader>
              <CardTitle>Newly Enrolled Students</CardTitle>
              <CardDescription>
                Select a month to view the students enrolled during that month.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingTrends ? (
                <div className="py-8 text-center text-sm text-gray-500">
                  Loading monthly enrollments...
                </div>
              ) : newEnrollmentMonthTrends.length > 0 ? (
                <>
                  <div className="mb-4 flex items-center gap-3">
                    <label
                      htmlFor="new-enrollment-year"
                      className="text-sm font-medium text-gray-700"
                    >
                      Year
                    </label>
                    <select
                      id="new-enrollment-year"
                      value={selectedNewEnrollmentYear}
                      onChange={(event) => {
                        setSelectedNewEnrollmentYear(Number(event.target.value));
                        setNewEnrollmentStudentPage(1);
                      }}
                      className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-900 shadow-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                    >
                      {newEnrollmentYears.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Enrollment month"
                    className="mb-4 flex flex-wrap gap-2"
                  >
                    {newEnrollmentMonthTrends.map((trend) => (
                    <button
                      key={`${selectedNewEnrollmentYear}-${trend.month}`}
                      type="button"
                      role="tab"
                      id={`enrollment-tab-${selectedNewEnrollmentYear}-${trend.month}`}
                      aria-selected={selectedNewEnrollmentMonth === trend.month}
                      aria-controls="newly-enrolled-students-panel"
                      onClick={() => {
                        setSelectedNewEnrollmentMonth(trend.month);
                        setNewEnrollmentStudentPage(1);
                      }}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                        selectedNewEnrollmentMonth === trend.month
                          ? "bg-red-800 text-white hover:bg-red-900"
                          : "border border-red-200 text-red-800 hover:bg-red-50"
                      }`}
                    >
                      {trend.month}{" "}
                      <span
                        className={`ml-1 inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          selectedNewEnrollmentMonth === trend.month
                            ? "bg-white/20 text-white"
                            : "bg-red-50 text-red-800"
                        }`}
                      >
                        {trend.enrollments}
                      </span>
                    </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="py-8 text-center text-sm text-gray-500">
                  No enrollment records are available yet.
                </p>
              )}
              {selectedNewEnrollmentMonth && !loadingTrends && (
                <div
                  id="newly-enrolled-students-panel"
                  role="tabpanel"
                  aria-labelledby={`enrollment-tab-${selectedNewEnrollmentYear}-${selectedNewEnrollmentMonth}`}
                  className="overflow-hidden rounded-xl border border-red-100 bg-white"
                >
                  <div className="border-b border-red-100 bg-red-50/50 px-4 py-3">
                    <h3 className="font-semibold text-gray-900">
                      Students enrolled in {selectedNewEnrollmentMonth} {selectedNewEnrollmentYear}
                    </h3>
                  </div>
                  {(() => {
                    const selectedTrend = newEnrollmentMonthTrends.find(
                      (trend) => trend.month === selectedNewEnrollmentMonth,
                    );
                    const monthStart = selectedTrend?.periodStart
                      ? new Date(selectedTrend.periodStart)
                      : null;
                    const monthEnd = selectedTrend?.periodEnd
                      ? new Date(selectedTrend.periodEnd)
                      : null;
                    const students = enrollmentTrendStudents
                      .filter((student) => {
                        const createdDate = getStudentCreatedDate(student);
                        return Boolean(
                          createdDate &&
                            monthStart &&
                            monthEnd &&
                            createdDate >= monthStart &&
                            createdDate <= monthEnd,
                        );
                      })
                      .sort(
                        (a, b) =>
                          (getStudentCreatedDate(b)?.getTime() || 0) -
                          (getStudentCreatedDate(a)?.getTime() || 0),
                      );
                    const pageSize = 10;
                    const totalPages = Math.max(
                      1,
                      Math.ceil(students.length / pageSize),
                    );
                    const currentPage = Math.min(
                      newEnrollmentStudentPage,
                      totalPages,
                    );
                    const visibleStudents = students.slice(
                      (currentPage - 1) * pageSize,
                      currentPage * pageSize,
                    );

                    return students.length > 0 ? (
                      <>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[600px] text-left text-sm">
                          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                              <th className="px-4 py-3 font-medium">Student name</th>
                              <th className="px-4 py-3 font-medium">PRN number</th>
                              <th className="px-4 py-3 font-medium">Center</th>
                              <th className="px-4 py-3 font-medium">Enrolled date &amp; time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {visibleStudents.map((student, index) => (
                              <tr key={student.id || student.PrnNumber || index}>
                                <td className="px-4 py-3 font-medium text-gray-900">
                                  <span className="inline-flex items-center gap-2">
                                    {student.fullName || student.name || student.username || student.studentName || "Unnamed student"}
                                    {(() => {
                                      const enrolledAt = getStudentCreatedDate(student);
                                      const isNew = Boolean(
                                        enrolledAt &&
                                          Date.now() - enrolledAt.getTime() <
                                            3 * 24 * 60 * 60 * 1000 &&
                                          enrolledAt.getTime() <= Date.now(),
                                      );
                                      return isNew ? (
                                        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                          New
                                        </span>
                                      ) : null;
                                    })()}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-gray-700">
                                  {student.PrnNumber || student.prnNumber || "—"}
                                </td>
                                <td className="px-4 py-3 text-gray-700">
                                  {getStudentCenter(student) || "—"}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                                  {getStudentCreatedDate(student)?.toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  }) || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          </table>
                        </div>
                        <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm text-gray-600" aria-live="polite">
                            Showing {(currentPage - 1) * pageSize + 1}–
                            {Math.min(currentPage * pageSize, students.length)} of {students.length} students
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={currentPage === 1}
                              onClick={() => setNewEnrollmentStudentPage(currentPage - 1)}
                              aria-label="Previous student page"
                            >
                              Previous
                            </Button>
                            <span className="text-sm tabular-nums text-gray-600">
                              Page {currentPage} of {totalPages}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={currentPage === totalPages}
                              onClick={() => setNewEnrollmentStudentPage(currentPage + 1)}
                              aria-label="Next student page"
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="px-4 py-6 text-center text-sm text-gray-500">
                        No students were enrolled in this month.
                      </p>
                    );
                  })()}
                </div>
              )}
            </CardContent>
            </Card>
          )}

          {activeDashboardTab === "Overview" && (
            <section aria-label="Overview summary widgets" className="mt-8">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                <Card className="min-w-0 border border-slate-200 bg-white shadow-sm md:order-1 xl:order-1 xl:min-h-[266px]">
                  <CardHeader className="flex-row items-start gap-2 space-y-0 px-3 pb-2 pt-3">
                    <BarChart3
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#8F2028]"
                    />
                    <div className="min-w-0">
                      <CardTitle
                        id="overview-course-summary-title"
                        className="text-base font-semibold leading-5"
                      >
                        Students by Course
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        Top 5 courses
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="px-3 pb-3 pt-0">
                    {loadingCategories ? (
                      <p
                        role="status"
                        className="py-5 text-center text-sm text-slate-500"
                      >
                        Loading course data...
                      </p>
                    ) : overviewCourseCategoryData.length > 0 ? (
                      <ul className="space-y-2">
                        {overviewCourseCategoryData.map((course) => {
                          const percentage =
                            totalCourseEnrollments > 0
                              ? Math.round(
                                  (course.value / totalCourseEnrollments) *
                                    100,
                                )
                              : 0;

                          return (
                            <li key={course.fullName} className="min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="min-w-0 truncate text-xs font-medium text-slate-700"
                                  title={course.fullName}
                                >
                                  {course.fullName}
                                </span>
                                <span className="shrink-0 text-xs tabular-nums text-slate-600">
                                  <span className="font-semibold text-slate-900">
                                    {course.value}
                                  </span>{" "}
                                  ({percentage}%)
                                </span>
                              </div>
                              <div
                                className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"
                                aria-hidden="true"
                              >
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${
                                      maxCourseCategoryValue > 0
                                        ? (course.value /
                                            maxCourseCategoryValue) *
                                          100
                                        : 0
                                    }%`,
                                    backgroundColor:
                                      course.fullName === "Other"
                                        ? "#CBD5E1"
                                        : "#8F2028",
                                  }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="py-5 text-center text-sm text-slate-500">
                        No course enrollment data yet.
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-2 min-h-9 justify-between px-2 text-xs text-[#8F2028] hover:bg-rose-50 hover:text-[#741a21]"
                      onClick={() => setActiveDashboardTab("Enrollments")}
                    >
                      View all courses
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>

                <Card className="min-w-0 border border-slate-200 bg-white shadow-sm md:col-span-2 md:order-3 xl:order-2 xl:min-h-[266px]">
                  <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 px-3 pb-2 pt-3">
                    <div className="min-w-0">
                      <CardTitle
                        id="overview-lead-timeline-title"
                        className="text-base font-semibold leading-5"
                      >
                        Lead Timelines
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        Recent leads and their status
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#8F2028]">
                        {loadingLeadTimeline
                          ? "—"
                          : `${leadTimelineTotalCount} leads`}
                      </span>
                      <Users
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-[#8F2028]"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="px-3 pb-3 pt-0">
                    {loadingLeadTimeline ? (
                      <p
                        role="status"
                        className="py-5 text-center text-sm text-slate-500"
                      >
                        Loading lead timelines...
                      </p>
                    ) : overviewLeadTimelineRecords.length > 0 ? (
                      <div className="sm:overflow-x-auto">
                        <table className="w-full table-fixed text-left text-xs sm:min-w-[560px]">
                          <thead className="hidden sm:table-header-group">
                            <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              <th className="w-[28%] px-1.5 py-2 font-semibold">
                                Student
                              </th>
                              <th className="w-[20%] px-1.5 py-2 font-semibold">
                                Contact
                              </th>
                              <th className="w-[19%] px-1.5 py-2 font-semibold">
                                Course
                              </th>
                              <th className="w-[17%] px-1.5 py-2 font-semibold">
                                Status
                              </th>
                              <th className="w-[16%] px-1.5 py-2 font-semibold">
                                Date
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overviewLeadTimelineRecords.map(
                              (registration) => (
                                <tr
                                  key={registration.id}
                                className="block border-b border-slate-100 py-1 text-slate-700 last:border-0 sm:table-row sm:border-0 sm:py-0"
                                >
                                <td className="block px-1.5 py-1.5 sm:table-cell sm:w-[28%] sm:py-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 truncate font-semibold text-slate-900">
                                      {registration.studentName ||
                                        "New enquiry"}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium sm:hidden ${statusStyle(registration.status).text}`}
                                    >
                                      {statusLabel(registration.status)}
                                    </span>
                                  </div>
                                  <span className="hidden text-[10px] text-slate-500 sm:block">
                                      {Number.isFinite(registration.age) &&
                                      registration.age > 0
                                        ? `Age ${registration.age}`
                                        : "Age not recorded"}
                                    </span>
                                  <div className="mt-0.5 space-y-0.5 text-[10px] text-slate-500 sm:hidden">
                                    <p className="truncate">
                                      {Number.isFinite(registration.age) &&
                                      registration.age > 0
                                        ? `Age ${registration.age}`
                                        : "Age not recorded"}
                                      {" · "}
                                      {registration.contactNumber || "—"}
                                    </p>
                                    <p className="truncate">
                                      {registration.programInterest || "—"}
                                      {" · "}
                                      {registration.createdAt
                                        ? new Date(
                                            registration.createdAt,
                                          ).toLocaleDateString("en-IN", {
                                            day: "2-digit",
                                            month: "short",
                                          })
                                        : "Date not recorded"}
                                    </p>
                                  </div>
                                  </td>
                                  <td
                                  className="hidden truncate px-1.5 py-0.5 sm:table-cell sm:w-[20%] sm:py-2"
                                    title={registration.contactNumber}
                                  >
                                    {registration.contactNumber || "—"}
                                  </td>
                                  <td
                                  className="hidden truncate px-1.5 py-0.5 sm:table-cell sm:w-[19%] sm:py-2"
                                    title={registration.programInterest}
                                  >
                                    {registration.programInterest || "—"}
                                  </td>
                                <td className="hidden px-1.5 py-0.5 sm:table-cell sm:w-[17%] sm:py-2">
                                    <span
                                      className={`inline-block max-w-full truncate rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium ${statusStyle(registration.status).text}`}
                                    >
                                      {statusLabel(registration.status)}
                                    </span>
                                  </td>
                                  <td className="hidden whitespace-nowrap px-1.5 py-0.5 text-slate-500 sm:table-cell sm:w-[16%] sm:py-2">
                                    {registration.createdAt
                                      ? new Date(
                                          registration.createdAt,
                                        ).toLocaleDateString("en-IN", {
                                          day: "2-digit",
                                          month: "short",
                                        })
                                      : "—"}
                                  </td>
                                </tr>
                              ),
                            )}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="py-5 text-center text-sm text-slate-500">
                        No enquiry timelines yet.
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-2 min-h-9 w-full justify-between px-2 text-xs text-[#8F2028] hover:bg-rose-50 hover:text-[#741a21]"
                      onClick={() => setActiveDashboardTab("Leads")}
                    >
                      View all leads
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>

                <Card className="min-w-0 border border-slate-200 bg-white shadow-sm md:order-2 xl:order-3 xl:min-h-[266px]">
                  <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 px-3 pb-2 pt-3">
                    <div className="min-w-0">
                      <CardTitle
                        id="overview-attendance-outlook-title"
                        className="text-base font-semibold leading-5"
                      >
                        Attendance Streak
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        {saturdayEligibleStudentCount > 0
                          ? "Students who may come on Saturday"
                          : "No students currently match Saturday's pattern"}
                      </CardDescription>
                    </div>
                    <CalendarRange
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#8F2028]"
                    />
                  </CardHeader>
                  <CardContent className="px-3 pb-3 pt-0">
                    {loadingOverview ? (
                      <p
                        role="status"
                        className="py-4 text-center text-sm text-slate-500"
                      >
                        Loading attendance history...
                      </p>
                    ) : (
                      <>
                        <div
                          className="flex items-center gap-1.5"
                          role="img"
                          aria-label={`Recent class history: ${
                            topSaturdayAttendancePattern?.matchingDayCount ?? 0
                          } Saturday classes out of ${
                            topSaturdayAttendancePattern?.recentClassDates
                              .length ?? 0
                          }`}
                        >
                          {Array.from({ length: 5 }, (_, index) => {
                            const classDate =
                              topSaturdayAttendancePattern?.recentClassDates[
                                index
                              ];
                            const wasSaturday = classDate?.getDay() === 6;

                            return (
                              <span
                                key={index}
                                title={
                                  classDate
                                    ? classDate.toLocaleDateString("en-IN", {
                                        day: "numeric",
                                        month: "short",
                                      })
                                    : "No class recorded"
                                }
                                className={`h-3.5 w-3.5 rounded-full ${
                                  wasSaturday
                                    ? "bg-emerald-500"
                                    : classDate
                                      ? "bg-rose-200"
                                      : "bg-slate-200"
                                }`}
                              />
                            );
                          })}
                        </div>
                        <div className="mt-2 flex items-baseline gap-2">
                          <p className="text-2xl font-bold leading-none tabular-nums text-slate-900">
                            {topSaturdayAttendancePattern
                              ? `${topSaturdayAttendancePattern.matchingDayCount}/${topSaturdayAttendancePattern.recentClassDates.length}`
                              : "0/5"}
                          </p>
                          <p className="text-xs text-slate-500">
                            Recent classes
                          </p>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {saturdayEligibleStudentCount} student
                          {saturdayEligibleStudentCount === 1 ? "" : "s"} meet
                          the Saturday pattern
                        </p>
                      </>
                    )}
                    <div
                      className={`mt-3 flex items-center gap-2 rounded-lg border p-2.5 ${
                        overviewData.totalUsers > 0 &&
                        overviewData.activeStudents === overviewData.totalUsers
                          ? "border-emerald-100 bg-emerald-50"
                          : "border-amber-100 bg-amber-50"
                      }`}
                    >
                      <CheckCircle2
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 ${
                          overviewData.totalUsers > 0 &&
                          overviewData.activeStudents ===
                            overviewData.totalUsers
                            ? "text-emerald-600"
                            : "text-amber-600"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {overviewData.totalUsers > 0 &&
                          overviewData.activeStudents === overviewData.totalUsers
                            ? "All student accounts are active"
                            : overviewData.totalUsers > 0
                              ? "Some accounts need review"
                              : "Account status unavailable"}
                        </p>
                        <p className="text-[10px] text-slate-600">
                          Account status is separate from attendance
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-2 min-h-9 justify-between px-2 text-xs text-[#8F2028] hover:bg-rose-50 hover:text-[#741a21]"
                      onClick={() => setActiveDashboardTab("Attendance")}
                    >
                      View all attendance
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </section>
          )}

          {/* Footer */}
          {activeDashboardTab === "Overview" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.4 }}
              className="mt-14 border-t border-red-100/80 pt-6"
            >
            <div className="flex flex-col gap-2 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between">
              <p>© {currentDateTime.getFullYear()} Cyborg Robotics Academy</p>
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium uppercase tracking-[0.14em] text-gray-400">
                <span>System Status: All systems operational</span>
              </div>
            </div>
            </motion.div>
          )}
          </div>

        </div>

        <Dialog open={drilldownOpen} onOpenChange={setDrilldownOpen}>
          <DialogContent
            showCloseButton={false}
            className="inset-0 h-dvh w-dvw max-w-none translate-x-0 translate-y-0 overflow-hidden rounded-none border-0 bg-white p-0 shadow-2xl sm:max-w-none"
            overlayClassName="bg-black/72 backdrop-blur-[3px]"
          >
            <div className="flex h-full min-h-0 flex-col">
              <DialogHeader className="sticky top-0 z-10 border-b border-gray-200 bg-white px-6 py-5 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 pr-4">
                    <DialogTitle>Enrollment Drill-down</DialogTitle>
                    <DialogDescription className="mt-1">
                      {drilldownContext
                        ? `You clicked ${drilldownContext.title}. Reviewing all linked records in that period.`
                        : "Matching records for the selected chart point"}
                    </DialogDescription>
                  </div>
                  <div className="flex items-start gap-3">
                    {drilldownContext ? (
                      <div className="rounded-2xl border border-red-100 bg-red-50/80 px-4 py-3 text-left">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-700">
                          Click Context
                        </p>
                        <p className="mt-1 text-sm font-semibold text-gray-900">
                          {drilldownContext.title}
                        </p>
                        <p className="mt-1 text-xs text-gray-600">
                          {drilldownContext.period}
                        </p>
                      </div>
                    ) : null}
                    <DialogClose asChild>
                      <button
                        type="button"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-200"
                        aria-label="Close drill-down"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </DialogClose>
                  </div>
                </div>

                {drilldownContext ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {drilldownContext.activeFilters.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[11px] font-medium text-gray-600"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : null}
              </DialogHeader>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
                {loadingRegistrationRecords ? (
                  <p role="status" className="mb-4 text-sm text-gray-500">
                    Loading registration details…
                  </p>
                ) : null}
                <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {[
                    {
                      label: "Student records",
                      value: drilldownDetails.students.length,
                      helper: "Enrollment entries in the selected period",
                      tone: "border-red-200 bg-gradient-to-br from-red-50 to-white text-red-700",
                    },
                    {
                      label: "Registration records",
                      value: drilldownDetails.registrations.length,
                      helper: "Registrations created during this period",
                      tone: "border-red-200 bg-gradient-to-br from-red-50 to-white text-red-700",
                    },
                    {
                      label: "Pending payments",
                      value: drilldownDetails.pendingPayments.length,
                      helper: "Payments still awaiting confirmation",
                      tone: "border-amber-200 bg-gradient-to-br from-amber-50 to-white text-amber-700",
                    },
                    {
                      label: "Needs trainer assignment",
                      value: drilldownDetails.unassignedStudents.length,
                      helper: "Students still missing a trainer",
                      tone: "border-slate-200 bg-gradient-to-br from-slate-50 to-white text-slate-700",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={`rounded-2xl border px-4 py-4 shadow-sm ${item.tone}`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em]">
                        {item.label}
                      </p>
                      <p className="mt-2 text-3xl font-bold text-gray-900">
                        {item.value}
                      </p>
                      <p className="mt-2 text-xs text-gray-500">
                        {item.helper}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid min-h-0 grid-cols-1 gap-5 xl:grid-cols-2">
                  {[
                    {
                      title: "Students",
                      subtitle: "Who enrolled during the clicked period",
                      items: drilldownDetails.students.map((student: any) => ({
                        primary:
                          student.fullName ||
                          student.username ||
                          student.studentName ||
                          "Unnamed student",
                        metaA: student.PrnNumber
                          ? `PRN ${student.PrnNumber}`
                          : "-",
                        metaB: getStudentCenter(student) || "-",
                        metaC: getStudentTrainer(student) || "No trainer",
                      })),
                      columns: ["Student", "PRN", "Center", "Trainer"],
                    },
                    {
                      title: "Registrations",
                      subtitle: "Registration records captured in this period",
                      items: drilldownDetails.registrations.map(
                        (registration: any) => ({
                          primary:
                            registration.studentName ||
                            registration.fullName ||
                            "Unnamed registration",
                          metaA:
                            registration.selectedCourseName ||
                            registration.courseName ||
                            registration.course ||
                            "-",
                          metaB:
                            registration.primaryParentContact ||
                            registration.parentPhone ||
                            "-",
                          metaC:
                            formatDateLabel(
                              getRegistrationCreatedDate(
                                registration,
                              )?.toISOString() || "",
                            ) || "-",
                        }),
                      ),
                      columns: ["Student", "Course", "Contact", "Date"],
                    },
                    {
                      title: "Pending Payments",
                      subtitle: "Open payment records tied to the period",
                      items: drilldownDetails.pendingPayments.map(
                        (payment: any) => ({
                          primary:
                            payment.studentName ||
                            payment.registrationDraft?.studentName ||
                            "Unnamed payment",
                          metaA:
                            payment.courseName || payment.course?.name || "-",
                          metaB: payment.orderId || "-",
                          metaC:
                            String(payment.status || "").toUpperCase() || "-",
                        }),
                      ),
                      columns: ["Student", "Course", "Order ID", "Status"],
                    },
                    {
                      title: "Unassigned Students",
                      subtitle: "Operational follow-up needed after enrollment",
                      items: drilldownDetails.unassignedStudents.map(
                        (student: any) => ({
                          primary:
                            student.fullName ||
                            student.username ||
                            student.studentName ||
                            "Unnamed student",
                          metaA: student.PrnNumber
                            ? `PRN ${student.PrnNumber}`
                            : "-",
                          metaB: getStudentCenter(student) || "-",
                          metaC: "Trainer not assigned",
                        }),
                      ),
                      columns: ["Student", "PRN", "Center", "Action"],
                    },
                  ].map((section) => (
                    <div
                      key={section.title}
                      className="rounded-2xl border border-gray-200 bg-white shadow-sm"
                    >
                      <div className="border-b border-gray-100 px-4 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-gray-900">
                              {section.title}
                            </h3>
                            <p className="mt-1 text-xs text-gray-500">
                              {section.subtitle}
                            </p>
                          </div>
                          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                            {section.items.length}
                          </span>
                        </div>
                      </div>

                      {section.items.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-gray-500">
                          No matching records in this period.
                        </div>
                      ) : (
                        <div className="max-h-[calc(94vh-360px)] overflow-y-auto">
                          <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr] gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
                            {section.columns.map((column) => (
                              <span key={column}>{column}</span>
                            ))}
                          </div>
                          <div className="divide-y divide-gray-100">
                            {section.items.map((item, index) => (
                              <div
                                key={`${section.title}-${index}`}
                                className="grid grid-cols-[1.6fr_1fr_1fr_1fr] gap-3 px-4 py-3 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-gray-900">
                                    {item.primary}
                                  </p>
                                </div>
                                <p className="truncate text-gray-600">
                                  {item.metaA}
                                </p>
                                <p className="truncate text-gray-600">
                                  {item.metaB}
                                </p>
                                <p className="truncate text-gray-600">
                                  {item.metaC}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={revenuePopupOpen} onOpenChange={setRevenuePopupOpen}>
          <DialogContent className="max-w-sm rounded-2xl">
            <DialogHeader>
              <DialogTitle>Revenue Detail</DialogTitle>
              <DialogDescription>
                Revenue collected for the selected period
              </DialogDescription>
            </DialogHeader>
            {selectedRevenuePoint ? (
              <div className="mt-2 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-5 text-center">
                <p className="text-sm font-medium text-emerald-700">
                  {selectedRevenuePoint.month}
                </p>
                <p className="mt-2 text-3xl font-bold text-gray-900">
                  {formatCurrency(selectedRevenuePoint.revenue)}
                </p>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </main>

      {notification && (
        <DashboardNotification
          title={notification.title}
          message={notification.message}
          type={notification.type}
          duration={10000}
          onClose={() => setNotification(null)}
        />
      )}
    </>
  );
};

const StatCard = ({
  title,
  value,
  change,
  icon,
  trend,
  helper,
  emphasis,
}: any) => {
  const isBrandPrimary =
    emphasis === "primary" &&
    (title === "Active Students" || title === "Revenue");

  return (
    <Card
      className={`overflow-hidden relative group shadow-lg transition-all hover:shadow-xl ${
        isBrandPrimary
          ? "border-0 bg-gradient-to-br from-[#6B1516] via-[#8B1A1B] to-[#AB2F30] text-white shadow-red-900/20"
          : emphasis === "primary"
            ? "border-0 bg-slate-950 text-white"
            : "bg-white/50 backdrop-blur-sm"
      }`}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle
          className={`text-sm font-medium ${
            isBrandPrimary
              ? "text-red-100/85"
              : emphasis === "primary"
                ? "text-slate-300"
                : "text-gray-600"
          }`}
        >
          {title}
        </CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div
          className={`text-2xl font-bold ${
            emphasis === "primary" ? "text-white" : "text-gray-900"
          }`}
        >
          {value}
        </div>
        {helper ? (
          <p
            className={`mt-1 text-xs ${
              isBrandPrimary
                ? "text-red-50/85"
                : emphasis === "primary"
                  ? "text-slate-300"
                  : "text-muted-foreground"
            }`}
          >
            {helper}
          </p>
        ) : null}
        <p
          className={`mt-2 flex items-center gap-1 text-xs ${
            isBrandPrimary
              ? "text-red-50"
              : emphasis === "primary"
                ? "text-slate-200"
                : "text-muted-foreground"
          }`}
        >
          {trend === "up" ? (
            <ArrowUpRight className="h-3 w-3 text-green-600" />
          ) : trend === "down" ? (
            <ArrowDownRight className="h-3 w-3 text-red-600" />
          ) : (
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
          )}
          <span
            className={
              trend === "up"
                ? "text-green-600 font-medium"
                : trend === "down"
                  ? "text-red-600 font-medium"
                  : "text-emerald-600 font-medium"
            }
          >
            {change.split(" ")[0]}
          </span>
          {change.split(" ").slice(1).join(" ")}
        </p>
      </CardContent>
    </Card>
  );
};

const getLocalDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function AdminLeadTimelineSection({
  registrations,
  loading,
}: {
  registrations: TrialRegistration[];
  loading: boolean;
}) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [enquiryFilter, setEnquiryFilter] = useState<"all" | "today">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | TrialRegistration["status"]>("all");
  const [trialBookingFilter, setTrialBookingFilter] = useState<"all" | "booked" | "not-booked">("all");
  const [outcomeFilter, setOutcomeFilter] = useState<
    "all" | Exclude<TrialRegistration["leadOutcome"], "">
  >("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const todayKey = getLocalDateKey(new Date());
  const isEnquiredToday = useCallback((registration: TrialRegistration) => {
    const created = registration.createdAt
      ? new Date(registration.createdAt)
      : registration.dateOfRegistration
        ? new Date(`${registration.dateOfRegistration}T00:00:00`)
        : null;
    return Boolean(
      created &&
        !Number.isNaN(created.getTime()) &&
        getLocalDateKey(created) === todayKey,
    );
  }, [todayKey]);

  const filteredRegistrations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...registrations]
      .filter((registration) => {
        const matchesSearch = !term || [
          registration.studentName,
          registration.age,
          registration.contactNumber,
          registration.email,
          registration.referralSource,
          registration.leadOutcome,
        ].some((value) => String(value || "").toLowerCase().includes(term));
        if (!matchesSearch) return false;
        if (enquiryFilter === "today" && !isEnquiredToday(registration)) return false;
        if (statusFilter !== "all" && registration.status !== statusFilter) return false;
        if (trialBookingFilter === "booked" && !registration.trialDate) return false;
        if (trialBookingFilter === "not-booked" && registration.trialDate) return false;
        if (outcomeFilter !== "all" && registration.leadOutcome !== outcomeFilter) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [registrations, search, enquiryFilter, statusFilter, trialBookingFilter, outcomeFilter, isEnquiredToday]);

  const totalPages = Math.max(1, Math.ceil(filteredRegistrations.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleRegistrations = filteredRegistrations.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const todayCount = registrations.filter(isEnquiredToday).length;
  const timelineSummary = [
    {
      label: "Total enquiries",
      value: registrations.length,
      icon: Users,
      iconClass: "bg-red-50 text-[#A81B1E]",
    },
   
   
  ];

  return (
    <section aria-labelledby="admin-lead-timeline-title" className="mb-8">
      <Card className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md shadow-slate-200/50">
        <CardHeader className="gap-4 border-b border-slate-100 bg-gradient-to-r from-white to-slate-50/70 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <CardTitle id="admin-lead-timeline-title" className="text-xl font-semibold text-slate-900">
              Student Lead Timelines
            </CardTitle>
            <CardDescription className="mt-1 max-w-2xl leading-relaxed">
              Follow each enquiry from registration through trials, follow-ups, and lead outcomes.
            </CardDescription>
          </div>
          <div className="w-full sm:max-w-sm">
            <Input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search name, phone, email, source, or outcome"
              aria-label="Search student lead timelines"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {timelineSummary.map(({ label, value, icon: Icon, iconClass }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xl font-bold leading-none tabular-nums text-slate-900">
                    {loading ? "—" : value}
                  </p>
                  <p className="mt-1 truncate text-xs font-medium text-slate-500">
                    {label}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
            <span className="text-xs text-slate-500">
              {search.trim() ||
              enquiryFilter !== "all" ||
              statusFilter !== "all" ||
              trialBookingFilter !== "all" ||
              outcomeFilter !== "all"
                ? `${filteredRegistrations.length} matching ${filteredRegistrations.length === 1 ? "enquiry" : "enquiries"}`
                : "Latest enquiries first"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="admin-timeline-enquiries-filter">Filter enquiries</label>
              <select
                id="admin-timeline-enquiries-filter"
                value={enquiryFilter}
                onChange={(event) => {
                  setEnquiryFilter(event.target.value as typeof enquiryFilter);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-red-500"
                aria-label="Filter enquiries"
              >
                <option value="all">All enquiries ({registrations.length})</option>
                <option value="today">Today ({todayCount})</option>
              </select>
              <label className="sr-only" htmlFor="admin-timeline-status-filter">Filter by status</label>
              <select
                id="admin-timeline-status-filter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as typeof statusFilter);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-red-500"
                aria-label="Filter by status"
              >
                <option value="all">All statuses</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <label className="sr-only" htmlFor="admin-timeline-trial-booking-filter">Filter by trial booking</label>
              <select
                id="admin-timeline-trial-booking-filter"
                value={trialBookingFilter}
                onChange={(event) => {
                  setTrialBookingFilter(event.target.value as typeof trialBookingFilter);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-red-500"
                aria-label="Filter by trial booking"
              >
                <option value="all">All trial bookings</option>
                <option value="booked">Booked</option>
                <option value="not-booked">Not booked</option>
              </select>
              <label className="sr-only" htmlFor="admin-timeline-outcome-filter">Filter by outcome</label>
              <select
                id="admin-timeline-outcome-filter"
                value={outcomeFilter}
                onChange={(event) => {
                  setOutcomeFilter(event.target.value as typeof outcomeFilter);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-red-500"
                aria-label="Filter by outcome"
              >
                <option value="all">All outcomes</option>
                {LEAD_OUTCOME_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>
          {loading ? (
            <p className="py-6 text-center text-sm text-gray-500">Loading student timelines…</p>
          ) : filteredRegistrations.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              {registrations.length
                ? "No timelines match your search."
                : "No enquiry timelines yet."}
            </p>
          ) : (
            <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
              <span>
                Showing <strong className="tabular-nums text-slate-900">{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredRegistrations.length)}</strong> of <strong className="tabular-nums text-slate-900">{filteredRegistrations.length}</strong>
              </span>
              <label className="flex items-center gap-2 text-xs">
                Rows
                <select
                  value={pageSize}
                  onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-sm"
                  aria-label="Rows per page"
                >
                  {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
            </div>
            <div
              aria-label="Student lead timeline records"
              className="h-[70vh] overflow-x-auto overflow-y-auto overscroll-contain rounded-xl border border-slate-200 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500"
              role="region"
              tabIndex={0}
            >
              <table className="w-full min-w-[980px] text-left text-sm">
                <caption className="sr-only">
                  Student enquiries with age, contact details, trial status, follow-up, and lead outcome
                </caption>
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-4 py-3.5 font-semibold">Enquiry</th>
                    <th scope="col" className="px-4 py-3.5 font-semibold">Age</th>
                    <th scope="col" className="px-4 py-3.5 font-semibold">Contact</th>
                    <th scope="col" className="px-4 py-3.5 font-semibold">Trial</th>
                    <th scope="col" className="px-4 py-3.5 font-semibold">Status / outcome</th>
                  </tr>
                </thead>
              {visibleRegistrations.map((registration) => {
                const expanded = expandedId === registration.id;
                const date = registration.createdAt
                  ? new Date(registration.createdAt)
                  : registration.dateOfRegistration
                    ? new Date(registration.dateOfRegistration)
                    : null;
                const followUpCount = (registration.followUpHistory || []).length;
                const timelineId = `admin-timeline-${registration.id}`;
                return (
                  <tbody key={registration.id} className="divide-y divide-slate-100">
                    <tr className={`text-slate-700 transition-colors hover:bg-red-50/30 ${expanded ? "bg-red-50/30" : ""}`}>
                      <th scope="row" className="px-4 py-4 align-top font-medium text-slate-900">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{registration.studentName || "New enquiry"}</span>
                          {date &&
                          !Number.isNaN(date.getTime()) &&
                          getLocalDateKey(date) === todayKey ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">New</span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs font-normal text-slate-500">
                          Enquired {date && !Number.isNaN(date.getTime())
                            ? date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
                            : "date not recorded"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : registration.id)}
                          aria-expanded={expanded}
                          aria-controls={timelineId}
                          aria-label={`${expanded ? "Hide" : "View"} timeline for ${registration.studentName || "student"}`}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-red-100 bg-white px-2 py-1 text-xs font-semibold text-[#A81B1E] shadow-sm transition hover:border-red-200 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                          {expanded ? "Hide" : "View"}
                        </button>
                      </th>
                      <td className="whitespace-nowrap px-4 py-4 align-top text-slate-700">
                        {Number.isFinite(registration.age) && registration.age > 0
                          ? `${registration.age} years`
                          : "—"}
                      </td>
                      <td className="px-4 py-4 align-top text-slate-700">
                        <span className="block font-medium">{registration.contactNumber || "—"}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{registration.email || ""}</span>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <span className="block font-medium text-slate-800">
                          {registration.trialDate
                            ? new Date(`${registration.trialDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                            : "Not booked"}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {registration.trialDate && registration.trialTime
                            ? registration.trialTime
                            : null}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <span className={`inline-flex rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold ${statusStyle(registration.status).text}`}>
                          {statusLabel(registration.status)}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-500">
                          Outcome: {registration.status === "show"
                            ? "Attended"
                            : registration.leadOutcome
                              ? leadOutcomeLabel(registration.leadOutcome)
                              : "Pending"}
                        </span>
                      </td>
                    </tr>
                    {expanded && (
                      <tr id={timelineId}>
                        <td colSpan={5} className="border-t border-slate-100 bg-slate-50 p-3 sm:p-4">
                          <div className="space-y-4">
                            <StudentTimelineStrip registration={registration} />
                            <section aria-label={`Follow-up history for ${registration.studentName || "student"}`} className="rounded-lg border border-slate-200 bg-white p-4">
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-slate-900">Follow-up history</h3>
                                <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
                                  {followUpCount} {followUpCount === 1 ? "entry" : "entries"}
                                </span>
                              </div>
                              {followUpCount ? (
                                <ol className="space-y-3">
                                  {(registration.followUpHistory || []).map((followUp, index) => (
                                    <li key={`${registration.id}-follow-up-${index}`} className="rounded-md border border-slate-100 bg-slate-50/70 p-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-xs font-semibold text-slate-800">
                                          Follow-up {index + 1}
                                          {followUp.date ? ` · ${new Date(`${followUp.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : " · Date not recorded"}
                                        </p>
                                        {followUp.updatedByEmail || followUp.updatedBy ? (
                                          <p className="text-xs text-slate-500">Logged by {followUp.updatedByEmail || followUp.updatedBy}</p>
                                        ) : null}
                                      </div>
                                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                                        {followUp.remark || "No remark recorded."}
                                      </p>
                                      <div className="mt-2 flex flex-wrap gap-2">
                                        {followUp.status ? <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">Trial: {statusLabel(followUp.status)}</span> : null}
                                        {followUp.leadTemp ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs capitalize text-amber-800">Lead: {followUp.leadTemp}</span> : null}
                                        {followUp.leadOutcome ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-800">Outcome: {leadOutcomeLabel(followUp.leadOutcome)}</span> : null}
                                      </div>
                                      {followUp.counsellorRemark ? <p className="mt-2 text-xs text-slate-600">Counsellor: {followUp.counsellorRemark}</p> : null}
                                      {followUp.closeRemark ? <p className="mt-1 text-xs text-slate-600">Close note: {followUp.closeRemark}</p> : null}
                                    </li>
                                  ))}
                                </ol>
                              ) : (
                                <p className="text-sm text-slate-500">No follow-up entries have been logged.</p>
                              )}
                            </section>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
              </table>
            </div>
            <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-end">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                <span className="text-xs tabular-nums text-slate-500">Page {currentPage} of {totalPages}</span>
                <button type="button" onClick={() => setPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage >= totalPages} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
              </div>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export default AdminDashboard;
