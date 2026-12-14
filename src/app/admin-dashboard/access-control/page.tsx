"use client";

import { Suspense, useState, useEffect, useRef, type ChangeEvent } from "react";
import { DocumentData } from "firebase/firestore";
import { db, authReady } from "@/lib/firebase";
import Image from "next/image";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  deleteField,
  query,
  where,
} from "firebase/firestore";
import { getAdminUserData } from "@/lib/admin-utils";
import { autoGenerateAndAssignPrn } from "@/lib/prn-utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  User,
  Shield,
  Edit,
  Trash2,
  Save,
  X,
  EyeOff,
  Users,
  UserCog,
  UserCheck,
  Camera,
  Eye,
  Loader2,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  ArrowLeft,
  AlertTriangle,
  KeyRound,
  GraduationCap,
  Info,
} from "lucide-react";
import AuthLoadingSpinner from "@/components/AuthLoadingSpinner";

interface UserData {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: Date;
  profileimage?: string;
  superAdmin?: boolean;
  authOnly?: boolean;
  schoolName?: string;
  grade?: string;
  parentName?: string;
  parentPhone?: string;
  studentPhone?: string;
  PrnNumber?: string;
  dateOfBirth?: string;
  currentAddress?: string;
}

const getMissingUserDetails = (user: UserData) => {
  const requiredDetails: Array<[keyof UserData, string]> = [
    ["name", "Name"],
    ["email", "Email"],
  ];
  if (user.role === "student") {
    requiredDetails.push(
      ["schoolName", "School"],
      ["grade", "Grade / class"],
      ["parentName", "Parent / guardian name"],
      ["parentPhone", "Parent / guardian phone"],
      ["dateOfBirth", "Date of birth"],
      ["currentAddress", "Current address"],
      ["PrnNumber", "Student ID / PRN"],
    );
  }
  return requiredDetails
    .filter(([field]) => !String(user[field] ?? "").trim())
    .map(([, label]) => label);
};

const CROP_PREVIEW_SIZE = 256;
const CROPPED_IMAGE_SIZE = 512;
const PAGE_SIZE = 10;
const ROLE_COLLECTIONS: Record<string, string> = {
  student: "students",
  trainer: "trainers",
  admin: "admins",
  sales: "sales",
  marketing: "marketing",
};
const getRoleForCollection = (collectionName: string) =>
  Object.entries(ROLE_COLLECTIONS).find(
    ([, name]) => name === collectionName,
  )?.[0] ?? "unassigned";

// Fixed set of Tailwind classes so the JIT compiler can statically detect
// them. Template-literal class names like `w-${size}` are silently purged
// in production builds and render as 0x0 elements.
const AVATAR_SIZE_CLASSES: Record<number, string> = {
  8: "w-8 h-8",
  10: "w-10 h-10",
  12: "w-12 h-12",
  14: "w-14 h-14",
};

const getSafeCreatedAt = (value: unknown): Date => {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    try {
      return (value as { toDate: () => Date }).toDate();
    } catch {
      return new Date();
    }
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const getAgeFromDateOfBirth = (value?: string) => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const birthDate = new Date(year, month - 1, day);
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) age -= 1;
  return age >= 0 ? age : null;
};

const RoleBadge = ({
  role,
  superAdmin,
}: {
  role: string;
  superAdmin?: boolean;
}) => {
  const config = superAdmin
    ? {
        bg: "bg-amber-50 border-amber-200 text-amber-700",
        dot: "bg-amber-400",
        label: "Super Admin",
      }
    : role === "unassigned"
      ? {
          bg: "bg-gray-50 border-gray-200 text-gray-700",
          dot: "bg-gray-400",
          label: "No profile",
        }
      : role === "sales"
        ? {
            bg: "bg-blue-50 border-blue-200 text-blue-700",
            dot: "bg-blue-400",
            label: "Sales",
          }
        : role === "marketing"
          ? {
              bg: "bg-fuchsia-50 border-fuchsia-200 text-fuchsia-700",
              dot: "bg-fuchsia-400",
              label: "Marketing",
            }
        : role === "admin"
        ? {
            bg: "bg-violet-50 border-violet-200 text-violet-700",
            dot: "bg-violet-400",
            label: "Admin",
          }
        : role === "trainer"
          ? {
              bg: "bg-emerald-50 border-emerald-200 text-emerald-700",
              dot: "bg-emerald-400",
              label: "Trainer",
            }
          : {
              bg: "bg-sky-50 border-sky-200 text-sky-700",
              dot: "bg-sky-400",
              label: "Student",
            };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${config.bg}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
};

// Pulse is reserved for "pending" — a state that genuinely needs attention.
// Pulsing every row regardless of status was visual noise on a dense table.
const StatusBadge = ({ status }: { status: string }) => {
  const config =
    status === "active"
      ? {
          bg: "bg-green-50 border-green-200 text-green-700",
          dot: "bg-green-400",
        }
      : status === "inactive"
        ? { bg: "bg-red-50 border-red-200 text-red-700", dot: "bg-red-400" }
        : {
            bg: "bg-yellow-50 border-yellow-200 text-yellow-700",
            dot: "bg-yellow-400",
          };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${config.bg}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${status === "pending" ? "animate-pulse" : ""} ${config.dot}`}
      />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
};

const Avatar = ({
  src,
  name,
  size = 10,
}: {
  src?: string;
  name: string;
  size?: number;
}) => (
  <div
    className={`flex-shrink-0 ${AVATAR_SIZE_CLASSES[size] ?? AVATAR_SIZE_CLASSES[10]} rounded-xl overflow-hidden ring-2 ring-white shadow-sm bg-gradient-to-br from-red-100 to-rose-200 flex items-center justify-center`}
  >
    {src ? (
      <Image
        src={src}
        alt={name}
        width={40}
        height={40}
        className="w-full h-full object-cover"
        onError={(e) => {
          (e.target as HTMLImageElement).src = "/assets/logo1.png";
        }}
      />
    ) : (
      <User className="w-5 h-5 text-red-700" />
    )}
  </div>
);

const SortIcon = ({
  active,
  direction,
}: {
  active: boolean;
  direction: "asc" | "desc";
}) =>
  active ? (
    direction === "desc" ? (
      <ChevronDown className="w-3.5 h-3.5 text-red-600" />
    ) : (
      <ChevronUp className="w-3.5 h-3.5 text-red-600" />
    )
  ) : (
    <ChevronDown className="w-3.5 h-3.5 text-gray-300" />
  );

// Reusable confirm dialog, styled to match the app's existing modal shell
// (crop/camera modals) instead of falling back to the native window.confirm.
const ConfirmDialog = ({
  title,
  message,
  confirmLabel = "Confirm",
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
    <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-5 flex gap-3">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${danger ? "bg-red-50" : "bg-amber-50"}`}
        >
          <AlertTriangle
            className={`w-5 h-5 ${danger ? "text-red-600" : "text-amber-600"}`}
          />
        </div>
        <div>
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <p className="text-sm text-gray-500 mt-1">{message}</p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50/50">
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg transition-all shadow-sm disabled:opacity-60 ${
            danger
              ? "bg-gradient-to-r from-red-700 to-red-600 hover:from-red-800 hover:to-red-700"
              : "bg-gradient-to-r from-gray-800 to-gray-700 hover:from-gray-900 hover:to-gray-800"
          }`}
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

// Lightweight skeleton rows shown while the table data is loading, so the
// layout doesn't jump the way a full-page spinner does.
const SkeletonRows = ({ rows = 6 }: { rows?: number }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      <tr key={i} className="animate-pulse">
        <td className="px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gray-200" />
            <div className="space-y-1.5">
              <div className="h-3 w-32 bg-gray-200 rounded" />
              <div className="h-2.5 w-40 bg-gray-100 rounded" />
            </div>
          </div>
        </td>
        <td className="px-5 py-3.5">
          <div className="h-5 w-20 bg-gray-200 rounded-md" />
        </td>
        <td className="px-5 py-3.5">
          <div className="h-5 w-16 bg-gray-200 rounded-md" />
        </td>
        <td className="px-5 py-3.5">
          <div className="h-3 w-20 bg-gray-200 rounded" />
        </td>
        <td className="px-5 py-3.5">
          <div className="h-4 w-12 bg-gray-100 rounded ml-auto" />
        </td>
      </tr>
    ))}
  </>
);

const AccessControlPageContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, userRole, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<UserData[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ageFilter, setAgeFilter] = useState("all");
  const [dataFilter, setDataFilter] = useState("all");
  const [fetchError, setFetchError] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    const requestedRole = searchParams.get("role");
    const supportedRoles = ["admin", "student", "sales", "marketing"];
    setRoleFilter(
      requestedRole && supportedRoles.includes(requestedRole)
        ? requestedRole
        : "all",
    );
  }, [searchParams]);

  // Edit is now a modal instead of an inline table row — keeps the table
  // compact and avoids layout shift when a row is being edited.
  const [editModalUser, setEditModalUser] = useState<UserData | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<UserData>>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("Pass@123456");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Delete confirmation, replacing window.confirm with an in-app dialog.
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    role: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [uploadingPhotoForUserId, setUploadingPhotoForUserId] = useState<
    string | null
  >(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [photoSourceMenuUserId, setPhotoSourceMenuUserId] = useState<
    string | null
  >(null);
  const [pendingPhotoUserId, setPendingPhotoUserId] = useState<string | null>(
    null,
  );
  const [cameraError, setCameraError] = useState("");
  const [selectedImageSrc, setSelectedImageSrc] = useState<string | null>(null);
  const [cropScale, setCropScale] = useState(1);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [sourceImageSize, setSourceImageSize] = useState({
    width: CROP_PREVIEW_SIZE,
    height: CROP_PREVIEW_SIZE,
  });
  const cropDragRef = useRef<{
    startX: number;
    startY: number;
    initialCropX: number;
    initialCropY: number;
    dragging: boolean;
  }>({
    startX: 0,
    startY: 0,
    initialCropX: 0,
    initialCropY: 0,
    dragging: false,
  });
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  }>({ key: "createdAt", direction: "desc" });

  // Pagination — data is already fetched in full client-side, so we just
  // slice the filtered/sorted array instead of re-rendering hundreds of rows.
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (authLoading) return;
    if (!user || userRole !== "admin") {
      router.push("/login");
      return;
    }
    const checkAdminDocument = async () => {
      try {
        const adminData = await getAdminUserData(user.uid);
        if (!adminData) {
          router.push("/create-user");
          return;
        }
        fetchUsers();
      } catch (error) {
        console.error("Error checking admin document:", error);
        router.push("/login");
      }
    };
    checkAdminDocument();
  }, [user, userRole, authLoading, router]);

  useEffect(() => {
    if (user && users.length > 0) {
      const currentUser = users.find((u) => u.email === user.email);
      if (currentUser?.superAdmin) setIsSuperAdmin(true);
    }
  }, [user, users]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setFetchError("");
      const collections = Object.values(ROLE_COLLECTIONS);
      let allUsers: UserData[] = [];
      for (const collectionName of collections) {
        try {
          const querySnapshot = await getDocs(collection(db, collectionName));
          querySnapshot.forEach((doc) => {
            const data = doc.data();
            allUsers.push({
              id: doc.id,
              name: data.name || data.fullName || data.username || "",
              email: data.email || "",
              role: getRoleForCollection(collectionName),
              status: data.status || "active",
              createdAt: getSafeCreatedAt(data.createdAt),
              profileimage:
                data.profileimage ||
                data.imageUrl ||
                data.imageUrls?.[0] ||
                undefined,
              superAdmin: data.superAdmin || false,
              schoolName: data.schoolName || data.school || "",
              grade: data.grade || data.gradeClass || data.className || "",
              parentName:
                data.parentName || data.parentGuardianName || data.primaryParentName || "",
              parentPhone:
                data.parentPhone || data.parentGuardianPhone || data.primaryParentPhone || "",
              PrnNumber: data.PrnNumber || data.prnNumber || "",
              dateOfBirth: data.dateOfBirth || data.birthDate || "",
              currentAddress: data.currentAddress || data.address || "",
            });
          });
        } catch (collectionError) {
          console.error(`Error fetching ${collectionName}:`, collectionError);
        }
      }
      try {
        const registrationsSnapshot = await getDocs(collection(db, "registrations"));
        const registrationByParentEmail = new Map<string, DocumentData>();
        registrationsSnapshot.forEach((registrationDoc) => {
          const registrationData = registrationDoc.data();
          const parentEmail = String(registrationData.primaryParentEmail || "")
            .trim()
            .toLowerCase();
          if (parentEmail && !registrationByParentEmail.has(parentEmail)) {
            registrationByParentEmail.set(parentEmail, registrationData);
          }
        });
        allUsers = allUsers.map((account) => {
          if (account.role !== "student") return account;
          const registrationData = registrationByParentEmail.get(
            account.email.trim().toLowerCase(),
          );
          if (!registrationData) return account;
          return {
            ...account,
            schoolName: account.schoolName || registrationData.schoolName || "",
            grade:
              account.grade || registrationData.class || registrationData.grade || "",
            parentName:
              account.parentName || registrationData.primaryParentName || "",
            parentPhone:
              account.parentPhone || registrationData.primaryParentContact || "",
            dateOfBirth:
              account.dateOfBirth || registrationData.dateOfBirth || "",
            currentAddress:
              account.currentAddress || registrationData.currentAddress || registrationData.address || "",
          };
        });
      } catch (registrationError) {
        console.error("Error fetching student registration details:", registrationError);
      }
      if (user) {
        try {
          const token = await user.getIdToken();
          const response = await fetch("/api/admin/auth-users", {
            headers: { Authorization: `Bearer ${token}` },
          });
          const responseData = (await response.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
            users?: Array<{
              id: string;
              name: string;
              email: string;
              disabled: boolean;
              createdAt: string;
            }>;
          };
          if (!response.ok) {
            const details = responseData.code
              ? ` (${responseData.code})`
              : ` (HTTP ${response.status})`;
            throw new Error(
              `${responseData.error || "Unable to load authentication users"}${details}`,
            );
          }
          const { users: authUsers = [] } = responseData as {
            users: Array<{
              id: string;
              name: string;
              email: string;
              disabled: boolean;
              createdAt: string;
            }>;
          };
          const existingUserIds = new Set(
            allUsers.map((existingUser) => existingUser.id),
          );
          allUsers.push(
            ...authUsers
              .filter((authUser) => !existingUserIds.has(authUser.id))
              .map((authUser) => ({
                id: authUser.id,
                name: authUser.name || "No profile",
                email: authUser.email,
                role: "unassigned",
                status: authUser.disabled ? "inactive" : "active",
                createdAt: getSafeCreatedAt(authUser.createdAt),
                authOnly: true,
              })),
          );
        } catch (authUsersError) {
          console.error(
            "Error fetching Firebase Authentication users:",
            authUsersError,
          );
          setFetchError(
            authUsersError instanceof Error
              ? authUsersError.message
              : "Unable to load Firebase Authentication users.",
          );
        }
      }
      const filteredUsersList = allUsers.filter(
        (user) => user.email !== "shrikantg199@gmail.com",
      );
      setUsers(filteredUsersList);
      setFilteredUsers(filteredUsersList);
    } catch (error) {
      console.error("Error fetching users:", error);
      setFetchError("Unable to load access control users from Firestore.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let result = [...users];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        (user) =>
          (user.name && user.name.toLowerCase().includes(term)) ||
          (user.email && user.email.toLowerCase().includes(term)),
      );
    }
    if (roleFilter !== "all")
      result = result.filter((user) => user.role === roleFilter);
    if (statusFilter !== "all")
      result = result.filter((user) => user.status === statusFilter);
    if (ageFilter !== "all") {
      result = result.filter((user) => {
        if (user.role !== "student") return false;
        const age = getAgeFromDateOfBirth(user.dateOfBirth);
        if (age === null) return false;
        if (ageFilter === "4-6") return age >= 4 && age < 6;
        if (ageFilter === "6-9") return age >= 6 && age < 9;
        if (ageFilter === "9-12") return age >= 9 && age < 12;
        return age >= 12;
      });
    }
    if (dataFilter === "missing")
      result = result.filter((user) => getMissingUserDetails(user).length > 0);
    else if (dataFilter === "complete")
      result = result.filter((user) => getMissingUserDetails(user).length === 0);
    result.sort((a, b) => {
      if (sortConfig.key === "createdAt") {
        const dateA = a.createdAt.getTime();
        const dateB = b.createdAt.getTime();
        return sortConfig.direction === "desc" ? dateB - dateA : dateA - dateB;
      } else if (sortConfig.key === "name") {
        const nameA = (a.name || "").toLowerCase();
        const nameB = (b.name || "").toLowerCase();
        return sortConfig.direction === "desc"
          ? nameB.localeCompare(nameA)
          : nameA.localeCompare(nameB);
      } else if (sortConfig.key === "email") {
        const emailA = (a.email || "").toLowerCase();
        const emailB = (b.email || "").toLowerCase();
        return sortConfig.direction === "desc"
          ? emailB.localeCompare(emailA)
          : emailA.localeCompare(emailB);
      } else if (sortConfig.key === "role") {
        const roleA = (a.role || "").toLowerCase();
        const roleB = (b.role || "").toLowerCase();
        return sortConfig.direction === "desc"
          ? roleB.localeCompare(roleA)
          : roleA.localeCompare(roleB);
      } else if (sortConfig.key === "status") {
        const statusA = (a.status || "").toLowerCase();
        const statusB = (b.status || "").toLowerCase();
        return sortConfig.direction === "desc"
          ? statusB.localeCompare(statusA)
          : statusA.localeCompare(statusB);
      }
      return 0;
    });
    setFilteredUsers(result);
    // Any change to the underlying result set can invalidate the current
    // page (e.g. searching down to 2 results while on page 3).
    setCurrentPage(1);
  }, [searchTerm, roleFilter, statusFilter, ageFilter, dataFilter, users, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const handleEditClick = async (user: UserData) => {
    if (user.authOnly) {
      alert(
        "This account has no Firestore profile. Create its profile before editing access details.",
      );
      return;
    }
    if (user.superAdmin && !isSuperAdmin) {
      alert("You cannot edit super admin users.");
      return;
    }
    const collectionName = ROLE_COLLECTIONS[user.role];
    let studentDetails: Partial<UserData> = {};
    if (user.role === "student" && collectionName) {
      try {
        const snapshot = await getDoc(doc(db, collectionName, user.id));
        if (snapshot.exists()) {
          const data = snapshot.data();
          studentDetails = {
            schoolName: data.schoolName || data.school || "",
            grade: data.grade || data.gradeClass || data.className || "",
            parentName: data.parentName || data.parentGuardianName || data.primaryParentName || "",
            parentPhone: data.parentPhone || data.parentGuardianPhone || data.primaryParentPhone || "",
            studentPhone: data.studentPhone || data.phone || data.phoneNumber || "",
            PrnNumber: data.PrnNumber || data.prnNumber || "",
            dateOfBirth: data.dateOfBirth || data.birthDate || "",
            currentAddress: data.currentAddress || data.address || "",
          };
        }
        if (user.email) {
          const registrationsQuery = query(
            collection(db, "registrations"),
            where("primaryParentEmail", "==", user.email),
          );
          const registrationsSnapshot = await getDocs(registrationsQuery);
          const matchingRegistration = registrationsSnapshot.docs[0];
          if (matchingRegistration) {
            const registrationData = matchingRegistration.data();
            studentDetails = {
              ...studentDetails,
              schoolName: registrationData.schoolName || studentDetails.schoolName || "",
              grade: registrationData.class || registrationData.grade || studentDetails.grade || "",
              parentName: registrationData.primaryParentName || studentDetails.parentName || "",
              parentPhone: registrationData.primaryParentContact || studentDetails.parentPhone || "",
              dateOfBirth: registrationData.dateOfBirth || studentDetails.dateOfBirth || "",
              currentAddress: registrationData.currentAddress || registrationData.address || studentDetails.currentAddress || "",
            };
          }
        }
      } catch (error) {
        console.error("Error loading student details:", error);
      }
    }
    setEditModalUser(user);
    setEditFormData({ ...user, ...studentDetails });
  };

  const handleCancelEdit = () => {
    setEditModalUser(null);
    setEditFormData({});
    setNewPassword("Pass@123456");
    setShowNewPassword(false);
  };

  const handleSaveChanges = async () => {
    if (!editModalUser) return;
    const editingUserId = editModalUser.id;
    const userBeingEdited = users.find((user) => user.id === editingUserId);
    if (userBeingEdited?.superAdmin && !isSuperAdmin) {
      alert("You cannot edit super admin users.");
      return;
    }
    try {
      setSavingEdit(true);
      const originalUser = users.find((user) => user.id === editingUserId);
      if (!originalUser) {
        alert(
          "Original user not found. Please refresh the page and try again.",
        );
        return;
      }
      if (editFormData.role && originalUser.role !== editFormData.role) {
        const originalCollectionName = ROLE_COLLECTIONS[originalUser.role];
        const newCollectionName = ROLE_COLLECTIONS[editFormData.role];
        const originalDocRef = doc(db, originalCollectionName, editingUserId);
        const originalDocSnapshot = await getDoc(originalDocRef);
        if (originalDocSnapshot.exists()) {
          const originalData = originalDocSnapshot.data() as DocumentData;
          const newDocRef = doc(db, newCollectionName, editingUserId);
          const newDocData: any = {
            ...originalData,
            name: editFormData.name || originalData.name,
            email: editFormData.email || originalData.email,
            status: editFormData.status || originalData.status,
            role: editFormData.role,
            updatedAt: new Date(),
          };
          const profileImageValue =
            editFormData.profileimage !== undefined
              ? editFormData.profileimage
              : originalData.profileimage || originalData.imageUrl || originalData.imageUrls?.[0];
          if (profileImageValue !== undefined) {
            newDocData.profileimage = profileImageValue;
            newDocData.imageUrl = profileImageValue;
            if (Array.isArray(originalData.imageUrls)) {
              newDocData.imageUrls = profileImageValue
                ? [profileImageValue, ...originalData.imageUrls.slice(1)]
                : [];
            }
          }
          await setDoc(newDocRef, newDocData);
          await deleteDoc(originalDocRef);
        }
      } else {
        const collectionName = ROLE_COLLECTIONS[originalUser.role];
        const userDocRef = doc(db, collectionName, editingUserId);
        const updateData: any = { updatedAt: new Date() };
        if (editFormData.name !== undefined)
          updateData.name = editFormData.name;
        if (editFormData.email !== undefined)
          updateData.email = editFormData.email;
        if (editFormData.status !== undefined) {
          updateData.status = editFormData.status;
          if (
            editFormData.status === "active" &&
            originalUser.status === "pending" &&
            originalUser.role === "student"
          )
            updateData.needsPrnGeneration = true;
        }
        if (editFormData.profileimage !== undefined)
          updateData.profileimage = editFormData.profileimage;
        else if (
          editFormData.profileimage === undefined &&
          originalUser.profileimage !== undefined
        )
          updateData.profileimage = originalUser.profileimage;
        if (originalUser.role === "trainer" && editFormData.profileimage !== undefined) {
          updateData.imageUrl = editFormData.profileimage;
          updateData.imageUrls = editFormData.profileimage
            ? [editFormData.profileimage]
            : [];
        }
        if (editFormData.role !== undefined)
          updateData.role = editFormData.role;
        if (originalUser.role === "student") {
          updateData.schoolName = editFormData.schoolName || "";
          updateData.grade = editFormData.grade || "";
          updateData.parentName = editFormData.parentName || "";
          updateData.parentPhone = editFormData.parentPhone || "";
          updateData.studentPhone = editFormData.studentPhone || "";
          updateData.dateOfBirth = editFormData.dateOfBirth || "";
          updateData.currentAddress = editFormData.currentAddress || "";
        }
        await updateDoc(userDocRef, updateData);
        if (updateData.needsPrnGeneration) {
          try {
            const studentDoc = await getDoc(userDocRef);
            if (studentDoc.exists()) {
              const studentData = studentDoc.data();
              const location = studentData.center || "KALYANI NAGAR";
              await autoGenerateAndAssignPrn(editingUserId, location);
              await updateDoc(userDocRef, {
                needsPrnGeneration: deleteField(),
              });
            }
          } catch (prnError) {
            console.error("Error generating PRN:", prnError);
          }
        }
      }
      setUsers(
        users.map((user) =>
          user.id === editingUserId
            ? ({
                ...user,
                name: editFormData.name || user.name,
                email: editFormData.email || user.email,
                status: editFormData.status || user.status,
                role: editFormData.role || user.role,
                profileimage:
                  editFormData.profileimage !== undefined
                    ? editFormData.profileimage
                    : user.profileimage,
              } as UserData)
            : user,
        ),
      );
      setEditModalUser(null);
      setEditFormData({});
    } catch (error) {
      console.error("Error updating user:", error);
      alert(
        "Error updating user. Please try again. Details: " +
          (error as Error).message,
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const requestDeleteUser = (userId: string, role: string, name: string) => {
    setDeleteTarget({ id: userId, role, name });
  };

  const confirmDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const collectionName = ROLE_COLLECTIONS[deleteTarget.role];
      await deleteDoc(doc(db, collectionName, deleteTarget.id));
      setUsers((prev) => prev.filter((user) => user.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (error) {
      console.error("Error deleting user:", error);
      alert("Failed to delete user. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const handleRoleChange = (role: string) =>
    setEditFormData({ ...editFormData, role });
  const handleStatusChange = (status: string) =>
    setEditFormData({ ...editFormData, status });

  const handleUpdatePassword = async () => {
    if (!editModalUser || newPassword.length < 6) {
      alert("Enter a password with at least 6 characters.");
      return;
    }
    try {
      setUpdatingPassword(true);
      if (!user) throw new Error("Not signed in");
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/reset-user-password", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId: editModalUser.id, password: newPassword }),
      });
      if (!response.ok) throw new Error("Password update failed");
      setNewPassword("Pass@123456");
      alert("Password updated successfully.");
    } catch (error) {
      console.error("Error updating user password:", error);
      alert("Could not update the password. Please try again.");
    } finally {
      setUpdatingPassword(false);
    }
  };

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
  };

  const resetCropState = () => {
    setCropModalOpen(false);
    setPhotoSourceMenuUserId(null);
    setPendingPhotoUserId(null);
    setSelectedImageSrc(null);
    setCropScale(1);
    setCropX(0);
    setCropY(0);
    setSourceImageSize({ width: CROP_PREVIEW_SIZE, height: CROP_PREVIEW_SIZE });
  };

  const openCropModalForImage = (imageSrc: string, userId: string) => {
    const image = new window.Image();
    image.onload = () => {
      setPhotoSourceMenuUserId(null);
      setCameraModalOpen(false);
      setCameraError("");
      setPendingPhotoUserId(userId);
      setSelectedImageSrc(imageSrc);
      setSourceImageSize({
        width: image.naturalWidth || CROP_PREVIEW_SIZE,
        height: image.naturalHeight || CROP_PREVIEW_SIZE,
      });
      setCropScale(1);
      setCropX(0);
      setCropY(0);
      setCropModalOpen(true);
    };
    image.onerror = () => alert("Selected file is not a valid image.");
    image.src = imageSrc;
  };

  const handlePhotoSelection = async (
    event: ChangeEvent<HTMLInputElement>,
    userId: string,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== "string") {
          alert("Failed to read selected photo.");
          return;
        }
        openCropModalForImage(result, userId);
      };
      reader.onerror = () => alert("Failed to read selected photo.");
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error preparing student photo:", error);
      alert(
        "Failed to prepare photo. Please try again. Details: " +
          (error as Error).message,
      );
    } finally {
      event.target.value = "";
    }
  };

  const handleOpenCamera = async (userId: string) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      alert("Camera is not supported in this browser.");
      return;
    }
    try {
      stopCameraStream();
      setPhotoSourceMenuUserId(null);
      setCameraError("");
      setPendingPhotoUserId(userId);
      setCameraModalOpen(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play();
      }
    } catch (error) {
      console.error("Error opening camera:", error);
      stopCameraStream();
      setCameraError(
        "Unable to access the laptop camera. Please allow browser camera permission and try again.",
      );
    }
  };

  const handleCaptureFromCamera = () => {
    if (!cameraVideoRef.current || !pendingPhotoUserId) return;
    const video = cameraVideoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || CROPPED_IMAGE_SIZE;
    canvas.height = video.videoHeight || CROPPED_IMAGE_SIZE;
    const context = canvas.getContext("2d");
    if (!context) {
      alert("Failed to capture photo from camera.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageSrc = canvas.toDataURL("image/jpeg", 0.92);
    stopCameraStream();
    openCropModalForImage(imageSrc, pendingPhotoUserId);
  };

  const handleCropAndUpload = async () => {
    if (!selectedImageSrc || !pendingPhotoUserId) return;
    try {
      setUploadingPhotoForUserId(pendingPhotoUserId);
      const image = new window.Image();
      image.onload = async () => {
        try {
          const baseScale = Math.max(
            CROP_PREVIEW_SIZE / sourceImageSize.width,
            CROP_PREVIEW_SIZE / sourceImageSize.height,
          );
          const finalScale = baseScale * cropScale;
          const drawWidth = sourceImageSize.width * finalScale;
          const drawHeight = sourceImageSize.height * finalScale;
          const drawX = cropX + (CROP_PREVIEW_SIZE - drawWidth) / 2;
          const drawY = cropY + (CROP_PREVIEW_SIZE - drawHeight) / 2;
          const canvas = document.createElement("canvas");
          canvas.width = CROPPED_IMAGE_SIZE;
          canvas.height = CROPPED_IMAGE_SIZE;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Unable to initialize image cropper");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          const exportScale = CROPPED_IMAGE_SIZE / CROP_PREVIEW_SIZE;
          context.drawImage(
            image,
            drawX * exportScale,
            drawY * exportScale,
            drawWidth * exportScale,
            drawHeight * exportScale,
          );
          const croppedBlob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (blob) => {
                if (blob) resolve(blob);
                else reject(new Error("Failed to generate cropped photo"));
              },
              "image/jpeg",
              0.92,
            );
          });
          const formData = new FormData();
          formData.append("file", croppedBlob, "student-profile.jpg");
          const response = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });
          const data = await response.json();
          if (!response.ok || !data.imageUrl)
            throw new Error(data.error || "Failed to upload photo");
          setEditFormData((prev) => ({ ...prev, profileimage: data.imageUrl }));
          resetCropState();
        } catch (error) {
          console.error("Error cropping student photo:", error);
          alert(
            "Failed to crop and upload photo. Please try again. Details: " +
              (error as Error).message,
          );
        } finally {
          setUploadingPhotoForUserId(null);
        }
      };
      image.onerror = () => {
        setUploadingPhotoForUserId(null);
        alert("Failed to load image for cropping.");
      };
      image.src = selectedImageSrc;
    } catch (error) {
      console.error("Error uploading cropped student photo:", error);
      setUploadingPhotoForUserId(null);
      alert(
        "Failed to upload cropped photo. Please try again. Details: " +
          (error as Error).message,
      );
    }
  };

  const clampCropPosition = (
    nextX: number,
    nextY: number,
    scale = cropScale,
  ) => {
    const scaledWidth = sourceImageSize.width * baseScale * scale;
    const scaledHeight = sourceImageSize.height * baseScale * scale;
    const maxOffsetX = Math.max((scaledWidth - CROP_PREVIEW_SIZE) / 2, 0);
    const maxOffsetY = Math.max((scaledHeight - CROP_PREVIEW_SIZE) / 2, 0);
    return {
      x: Math.min(Math.max(nextX, -maxOffsetX), maxOffsetX),
      y: Math.min(Math.max(nextY, -maxOffsetY), maxOffsetY),
    };
  };

  const baseScale = Math.max(
    CROP_PREVIEW_SIZE / sourceImageSize.width,
    CROP_PREVIEW_SIZE / sourceImageSize.height,
  );
  const previewScale = baseScale * cropScale;
  const previewWidth = sourceImageSize.width * previewScale;
  const previewHeight = sourceImageSize.height * previewScale;
  const previewLeft = cropX + (CROP_PREVIEW_SIZE - previewWidth) / 2;
  const previewTop = cropY + (CROP_PREVIEW_SIZE - previewHeight) / 2;

  useEffect(() => {
    const clamped = clampCropPosition(cropX, cropY);
    if (clamped.x !== cropX) setCropX(clamped.x);
    if (clamped.y !== cropY) setCropY(clamped.y);
  }, [cropScale, selectedImageSrc, sourceImageSize, cropX, cropY]);

  useEffect(() => {
    if (!cameraModalOpen) stopCameraStream();
    return () => {
      stopCameraStream();
    };
  }, [cameraModalOpen]);

  const handleCropPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    cropDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      initialCropX: cropX,
      initialCropY: cropY,
      dragging: true,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handleCropPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!cropDragRef.current.dragging) return;
    const deltaX = event.clientX - cropDragRef.current.startX;
    const deltaY = event.clientY - cropDragRef.current.startY;
    const clamped = clampCropPosition(
      cropDragRef.current.initialCropX + deltaX,
      cropDragRef.current.initialCropY + deltaY,
    );
    setCropX(clamped.x);
    setCropY(clamped.y);
  };
  const handleCropPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    cropDragRef.current.dragging = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleOpenPhotoSourceMenu = (user: UserData) => {
    if (user.superAdmin && !isSuperAdmin) return;
    if (uploadingPhotoForUserId === user.id) return;
    setPhotoSourceMenuUserId(user.id);
  };

  const handleSort = (key: string) => {
    setSortConfig((prevConfig) => ({
      key,
      direction:
        prevConfig.key === key && prevConfig.direction === "desc"
          ? "asc"
          : "desc",
    }));
  };

  // Only block the whole page while we don't yet know who the user is.
  // Once auth resolves, data loading is shown as an in-page skeleton instead
  // so the header/filters/layout don't disappear and reflow on every refetch.
  if (authLoading) return <AuthLoadingSpinner />;

  const statsData = [
    {
      label: "Total Users",
      value: users.length,
      icon: Users,
      color: "text-red-700",
      bg: "bg-red-50",
      border: "border-red-100",
    },
    {
      label: "Active",
      value: users.filter((u) => u.status === "active").length,
      icon: UserCheck,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
      border: "border-emerald-100",
    },
    {
      label: "Inactive",
      value: users.filter((u) => u.status === "inactive").length,
      icon: EyeOff,
      color: "text-amber-600",
      bg: "bg-amber-50",
      border: "border-amber-100",
    },
    {
      label: "Admins",
      value: users.filter((u) => u.role === "admin").length,
      icon: Shield,
      color: "text-violet-600",
      bg: "bg-violet-50",
      border: "border-violet-100",
    },
  ];

  const thClass =
    "px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider cursor-pointer select-none";

  const editingIsStudent = editModalUser?.role === "student";
  const editingCanUploadPhoto =
    editModalUser?.role === "student" || editModalUser?.role === "trainer";
  const editIsLockedSuperAdmin = !!(editModalUser?.superAdmin && !isSuperAdmin);

  return (
    <div className="min-h-screen bg-gray-50/80">
      {/* Top bar */}
      <div className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-gray-200 shadow-sm rounded-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-700 to-red-500 flex items-center justify-center shadow-sm">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-gray-900 leading-tight">
                Access Control
              </h1>
              <p className="text-xs text-gray-500 leading-tight">
                Manage roles & permissions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchUsers}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-all disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              onClick={() => router.push("/admin-dashboard")}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-gradient-to-r from-red-700 to-red-600 rounded-lg hover:from-red-800 hover:to-red-700 transition-all shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Dashboard
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-3 animate-pulse"
                >
                  <div className="w-10 h-10 rounded-lg bg-gray-200 flex-shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-2.5 w-16 bg-gray-200 rounded" />
                    <div className="h-5 w-10 bg-gray-200 rounded" />
                  </div>
                </div>
              ))
            : statsData.map(
                ({ label, value, icon: Icon, color, bg, border }) => (
                  <div
                    key={label}
                    className={`bg-white rounded-xl border ${border} p-4 flex items-center gap-3 hover:shadow-md transition-shadow`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg ${bg} flex items-center justify-center flex-shrink-0`}
                    >
                      <Icon className={`w-5 h-5 ${color}`} />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium">
                        {label}
                      </p>
                      <p className="text-2xl font-bold text-gray-900 leading-tight">
                        {value}
                      </p>
                    </div>
                  </div>
                ),
              )}
        </div>

        {/* Error */}
        {fetchError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
            <span className="w-2 h-2 bg-red-500 rounded-full flex-shrink-0" />
            {fetchError}
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by name or email..."
                className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 bg-gray-50/50 outline-none transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 bg-gray-50/50 outline-none transition-all text-gray-700"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="trainer">Trainer</option>
              <option value="student">Student</option>
              <option value="sales">Sales</option>
              <option value="marketing">Marketing</option>
            </select>
            <select
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 bg-gray-50/50 outline-none transition-all text-gray-700"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Pending</option>
            </select>
            <select
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 bg-gray-50/50 outline-none transition-all text-gray-700"
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value)}
              aria-label="Filter students by age"
            >
              <option value="all">All Ages</option>
              <option value="4-6">Age 4–5</option>
              <option value="6-9">Age 6–8</option>
              <option value="9-12">Age 9–11</option>
              <option value="12+">Age 12 and above</option>
            </select>
            <select
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 bg-gray-50/50 outline-none transition-all text-gray-700"
              value={dataFilter}
              onChange={(e) => setDataFilter(e.target.value)}
              aria-label="Filter by profile completeness"
            >
              <option value="all">All Profiles</option>
              <option value="missing">Incomplete Profiles</option>
              <option value="complete">Complete Profiles</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700">
              {loading ? (
                <span className="text-gray-400 font-normal">
                  Loading users…
                </span>
              ) : (
                <>
                  {filteredUsers.length}{" "}
                  <span className="text-gray-400 font-normal">
                    user{filteredUsers.length !== 1 ? "s" : ""} found
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/60">
                  <th className={thClass} onClick={() => handleSort("name")}>
                    <div className="flex items-center gap-1">
                      User{" "}
                      <SortIcon
                        active={sortConfig.key === "name"}
                        direction={sortConfig.direction}
                      />
                    </div>
                  </th>
                  <th className={thClass} onClick={() => handleSort("role")}>
                    <div className="flex items-center gap-1">
                      Role{" "}
                      <SortIcon
                        active={sortConfig.key === "role"}
                        direction={sortConfig.direction}
                      />
                    </div>
                  </th>
                  <th className={thClass} onClick={() => handleSort("status")}>
                    <div className="flex items-center gap-1">
                      Status{" "}
                      <SortIcon
                        active={sortConfig.key === "status"}
                        direction={sortConfig.direction}
                      />
                    </div>
                  </th>
                  <th
                    className={thClass}
                    onClick={() => handleSort("createdAt")}
                  >
                    <div className="flex items-center gap-1">
                      Created{" "}
                      <SortIcon
                        active={sortConfig.key === "createdAt"}
                        direction={sortConfig.direction}
                      />
                    </div>
                  </th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <SkeletonRows rows={6} />
                ) : paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-16 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center">
                          <Users className="w-6 h-6 text-gray-300" />
                        </div>
                        <p className="text-sm text-gray-500 font-medium">
                          No users found
                        </p>
                        <p className="text-xs text-gray-400">
                          Try adjusting your filters
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-gray-50/80 transition-colors group"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar src={user.profileimage} name={user.name} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {user.name}
                              </p>
                              {(() => {
                                const missingDetails = getMissingUserDetails(user);
                                return missingDetails.length > 0 ? (
                                  <span className="relative inline-flex flex-shrink-0 group/info" tabIndex={0} aria-label={`Missing details: ${missingDetails.join(", ")}`}>
                                    <Info className="w-4 h-4 text-red-700" />
                                    <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 hidden w-52 -translate-x-1/2 rounded-lg bg-gray-900 px-3 py-2 text-xs font-normal text-white shadow-lg group-hover/info:block group-focus/info:block">
                                      Missing: {missingDetails.join(", ")}
                                    </span>
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <p className="text-xs text-gray-400 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <RoleBadge
                          role={user.role}
                          superAdmin={user.superAdmin}
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={user.status} />
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-500">
                        {user.createdAt.toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-5 py-3.5">
                        {/* Always visible — the previous opacity-0/group-hover
                            approach made these unreachable on touch devices,
                            which have no hover state. */}
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleEditClick(user)}
                            disabled={
                              user.authOnly ||
                              (user.superAdmin && !isSuperAdmin)
                            }
                            className="p-2 rounded-lg text-blue-500 hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() =>
                              requestDeleteUser(user.id, user.role, user.name)
                            }
                            className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && filteredUsers.length > 0 && (
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-gray-100">
              <p className="text-xs text-gray-500">
                Showing{" "}
                <span className="font-medium text-gray-700">
                  {(currentPage - 1) * PAGE_SIZE + 1}
                </span>
                –
                <span className="font-medium text-gray-700">
                  {Math.min(currentPage * PAGE_SIZE, filteredUsers.length)}
                </span>{" "}
                of{" "}
                <span className="font-medium text-gray-700">
                  {filteredUsers.length}
                </span>
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs text-gray-500 px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit User Modal — z-40, deliberately lower than the photo-source
          menu / crop modal / camera modal (z-50) it can trigger, so those
          render on top instead of being covered (and their buttons blocked
          from receiving clicks) by this modal's own overlay. */}
      {editModalUser && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[min(92vh,850px)] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-white to-red-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                  <UserCog className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    Edit User
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Manage account access and profile details
                  </p>
                </div>
              </div>
              <button
                onClick={handleCancelEdit}
                disabled={savingEdit}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5 overflow-y-auto">
              <div className="flex items-center gap-3">
                <div className="relative flex-shrink-0 w-14 h-14 rounded-xl overflow-hidden ring-2 ring-white shadow-sm bg-gradient-to-br from-red-100 to-rose-200 flex items-center justify-center">
                  {editFormData.profileimage || editModalUser.profileimage ? (
                    <Image
                      src={
                        editFormData.profileimage ||
                        editModalUser.profileimage ||
                        ""
                      }
                      alt={editModalUser.name}
                      width={56}
                      height={56}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          "/assets/logo1.png";
                      }}
                    />
                  ) : (
                    <User className="w-6 h-6 text-red-700" />
                  )}
                  {editingCanUploadPhoto && (
                    <button
                      type="button"
                      onClick={() => handleOpenPhotoSourceMenu(editModalUser)}
                      disabled={
                        uploadingPhotoForUserId === editModalUser.id ||
                        editIsLockedSuperAdmin
                      }
                      className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 hover:opacity-100 transition-opacity rounded-xl"
                    >
                      {uploadingPhotoForUserId === editModalUser.id ? (
                        <Loader2 className="w-4 h-4 text-white animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4 text-white" />
                      )}
                    </button>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {editModalUser.name || "Unnamed user"}
                  </p>
                  <p className="text-xs text-gray-400 truncate">
                    {editModalUser.email}
                  </p>
                  {editingCanUploadPhoto && editFormData.profileimage && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditFormData((prev) => ({
                          ...prev,
                          profileimage: "",
                        }))
                      }
                      className="text-xs text-red-500 hover:text-red-700 mt-1"
                    >
                      Remove photo
                    </button>
                  )}
                </div>
              </div>

              {editModalUser.role === "trainer" && !editIsLockedSuperAdmin && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-gray-700 mb-1.5" htmlFor="trainer-profile-image-url">
                    Trainer image URL
                  </label>
                  <input
                    id="trainer-profile-image-url"
                    type="url"
                    value={editFormData.profileimage || ""}
                    placeholder="https://example.com/trainer-photo.jpg"
                    onChange={(e) => setEditFormData((prev) => ({ ...prev, profileimage: e.target.value }))}
                    className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white"
                  />
                  <p className="mt-1 text-xs text-gray-500">Use a publicly accessible image URL. Save Changes to apply it.</p>
                  <button
                    type="button"
                    onClick={() => handleOpenPhotoSourceMenu(editModalUser)}
                    disabled={uploadingPhotoForUserId === editModalUser.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                  >
                    {uploadingPhotoForUserId === editModalUser.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                    Upload or take a photo
                  </button>
                </div>
              )}

              {editingCanUploadPhoto && (
                <input
                  id={`profile-photo-${editModalUser.id}`}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={
                    uploadingPhotoForUserId === editModalUser.id ||
                    editIsLockedSuperAdmin
                  }
                  onChange={(e) =>
                    void handlePhotoSelection(e, editModalUser.id)
                  }
                />
              )}

              {editIsLockedSuperAdmin ? (
                <p className="text-xs text-amber-600 italic font-medium bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                  This is a Super Admin account — only another Super Admin can
                  change it.
                </p>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={editFormData.name || ""}
                      placeholder="Enter name"
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          name: e.target.value,
                        })
                      }
                      className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 outline-none bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={editFormData.email || ""}
                      placeholder="Enter email"
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          email: e.target.value,
                        })
                      }
                      className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 outline-none bg-white"
                    />
                  </div>
                  {editFormData.role === "student" && (
                    <div className="space-y-4 rounded-2xl border border-red-100 bg-gradient-to-br from-red-50/70 via-white to-white p-4 sm:p-5">
                      <div className="flex items-center gap-3 border-b border-red-100 pb-3">
                        <div className="w-9 h-9 rounded-xl bg-white border border-red-100 text-red-700 flex items-center justify-center shadow-sm"><GraduationCap className="w-5 h-5" /></div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">Student details</h3>
                          <p className="text-xs text-gray-500 mt-0.5">School and contact information</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">School</label>
                          <input type="text" value={editFormData.schoolName || ""} placeholder="Enter school" onChange={(e) => setEditFormData((prev) => ({ ...prev, schoolName: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Grade / class</label>
                          <input type="text" value={editFormData.grade || ""} placeholder="Enter grade or class" onChange={(e) => setEditFormData((prev) => ({ ...prev, grade: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Date of birth</label>
                          <input type="date" value={editFormData.dateOfBirth || ""} onChange={(e) => setEditFormData((prev) => ({ ...prev, dateOfBirth: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Current address</label>
                          <textarea value={editFormData.currentAddress || ""} placeholder="Enter current address" onChange={(e) => setEditFormData((prev) => ({ ...prev, currentAddress: e.target.value }))} rows={3} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white resize-y" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Parent / guardian name</label>
                          <input type="text" value={editFormData.parentName || ""} placeholder="Enter parent or guardian name" onChange={(e) => setEditFormData((prev) => ({ ...prev, parentName: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Parent / guardian phone</label>
                          <input type="tel" value={editFormData.parentPhone || ""} placeholder="Enter phone number" onChange={(e) => setEditFormData((prev) => ({ ...prev, parentPhone: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Student phone <span className="font-normal text-gray-400">(optional)</span></label>
                          <input type="tel" value={editFormData.studentPhone || ""} placeholder="Enter phone number" onChange={(e) => setEditFormData((prev) => ({ ...prev, studentPhone: e.target.value }))} className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-red-400 focus:ring-2 focus:ring-red-500/10 bg-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1.5">Student ID / PRN</label>
                          <input type="text" value={editFormData.PrnNumber || ""} readOnly placeholder="Not assigned" className="block w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-100 text-gray-500" />
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Role
                      </label>
                      <select
                        value={editFormData.role || ""}
                        onChange={(e) => handleRoleChange(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 outline-none bg-white"
                      >
                        <option value="admin">Admin</option>
                        <option value="trainer">Trainer</option>
                        <option value="student">Student</option>
                        <option value="sales">Sales</option>
                        <option value="marketing">Marketing</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Status
                      </label>
                      <select
                        value={editFormData.status || ""}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-400 outline-none bg-white"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="pending">Pending</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <label htmlFor="admin-new-password" className="block text-xs font-medium text-amber-900">
                      Set a new password
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="admin-new-password"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={6}
                        maxLength={128}
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        placeholder="At least 6 characters"
                        className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((visible) => !visible)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                        aria-pressed={showNewPassword}
                        className="inline-flex items-center justify-center rounded-lg border border-amber-200 bg-white px-3 text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                      <button type="button" onClick={() => void handleUpdatePassword()} disabled={updatingPassword || newPassword.length < 6} className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50">
                        {updatingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                        Set password
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-gray-50/80">
              <button
                onClick={handleCancelEdit}
                disabled={savingEdit}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveChanges}
                disabled={savingEdit || editIsLockedSuperAdmin}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-red-700 to-red-600 rounded-lg hover:from-red-800 hover:to-red-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                {savingEdit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete this user?"
          message={`This permanently removes ${deleteTarget.name || "this user"}'s ${deleteTarget.role} profile. This can't be undone.`}
          confirmLabel="Delete"
          danger
          busy={deleting}
          onConfirm={confirmDeleteUser}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Crop Modal */}
      {cropModalOpen && selectedImageSrc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Crop Photo
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Drag to position, scroll to zoom
                </p>
              </div>
              <button
                onClick={resetCropState}
                disabled={!!uploadingPhotoForUserId}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-5">
              <div className="flex justify-center">
                <div
                  className="relative overflow-hidden rounded-2xl bg-gray-900 shadow-inner cursor-move"
                  style={{
                    width: `${CROP_PREVIEW_SIZE}px`,
                    height: `${CROP_PREVIEW_SIZE}px`,
                  }}
                  onPointerDown={handleCropPointerDown}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={handleCropPointerUp}
                  onPointerCancel={handleCropPointerUp}
                  onPointerLeave={handleCropPointerUp}
                >
                  <img
                    src={selectedImageSrc}
                    alt="Crop preview"
                    className="absolute max-w-none select-none pointer-events-none"
                    draggable={false}
                    style={{
                      width: `${previewWidth}px`,
                      height: `${previewHeight}px`,
                      left: `${previewLeft}px`,
                      top: `${previewTop}px`,
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 border-2 border-white/60 shadow-[inset_0_0_0_9999px_rgba(0,0,0,0.2)] rounded-2xl" />
                </div>
              </div>
              <div className="mt-5">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-gray-600">
                    Zoom
                  </label>
                  <span className="text-xs text-gray-400">
                    {Math.round(cropScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={cropScale}
                  onChange={(e) => setCropScale(Number(e.target.value))}
                  className="w-full accent-red-600"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50/50">
              <button
                onClick={resetCropState}
                disabled={!!uploadingPhotoForUserId}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleCropAndUpload()}
                disabled={!!uploadingPhotoForUserId}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-red-700 to-red-600 rounded-lg hover:from-red-800 hover:to-red-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                {uploadingPhotoForUserId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                Crop & Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Modal */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Camera
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Capture photo, then crop before upload
                </p>
              </div>
              <button
                onClick={() => {
                  setCameraModalOpen(false);
                  setPendingPhotoUserId(null);
                  setCameraError("");
                }}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-5">
              <div className="rounded-xl overflow-hidden bg-black aspect-square">
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              {cameraError && (
                <p className="mt-3 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 border border-red-100">
                  {cameraError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50/50">
              <button
                onClick={() => {
                  setCameraModalOpen(false);
                  setPendingPhotoUserId(null);
                  setCameraError("");
                }}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCaptureFromCamera}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-red-700 to-red-600 rounded-lg hover:from-red-800 hover:to-red-700 transition-all shadow-sm"
              >
                <Camera className="w-4 h-4" />
                Capture
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Source Menu */}
      {photoSourceMenuUserId && !cropModalOpen && !cameraModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setPhotoSourceMenuUserId(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900">
                Update Photo
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Choose source, then crop before upload
              </p>
            </div>
            <div className="px-5 py-4 space-y-2">
              <button
                type="button"
                onClick={() => void handleOpenCamera(photoSourceMenuUserId)}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-gray-700 border border-gray-200 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all"
              >
                <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                  <Camera className="w-4 h-4 text-red-600" />
                </div>
                Open Camera
              </button>
              <label
                htmlFor={`profile-photo-${photoSourceMenuUserId}`}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-gray-700 border border-gray-200 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <User className="w-4 h-4 text-blue-600" />
                </div>
                Choose from Gallery
              </label>
            </div>
            <div className="px-5 py-4 border-t border-gray-100 bg-gray-50/50 flex justify-end">
              <button
                onClick={() => setPhotoSourceMenuUserId(null)}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const AccessControlPage = () => (
  <Suspense fallback={<AuthLoadingSpinner />}>
    <AccessControlPageContent />
  </Suspense>
);

export default AccessControlPage;
