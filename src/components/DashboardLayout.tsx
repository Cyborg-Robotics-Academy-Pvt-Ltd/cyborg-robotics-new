"use client";
import React, {
  useState,
  useCallback,
  useMemo,
  useRef as useReactRef,
} from "react";
import { useEffect, useRef } from "react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";
import { IconUserBolt, IconUsers } from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import Image from "next/image";
import logo from "../../public/assets/logo1.png";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { clearServerAuthSession } from "@/lib/server-auth-session";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import {
  BookOpenText,
  CalendarDays,
  ChevronDown,
  Clapperboard,
  FilePen,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCheck,
  UserCog,
  UserLock,
  UserPlus,
} from "lucide-react";
import { PanelRightOpen, PanelRightClose } from "@/components/ui/panel-buttons";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import {
  DEFAULT_PROFILE_IMAGE,
  getProfileImageUrl,
  getProfileImageThumbnailUrl,
} from "@/lib/profile-image-url";

type Role = "admin" | "trainer" | "student" | "sales" | "marketing";

interface DashboardLayoutProps {
  role: Role;
  name?: string;
  children: React.ReactNode;
  linkOverrides?: Partial<
    Record<string, { activeWhen?: (pathname: string) => boolean }>
  >;
}

interface DashboardNavItem {
  label: string;
  href?: string;
  icon: React.ReactNode;
  activeWhen?: (pathname: string) => boolean;
  children?: Array<{
    label: string;
    href: string;
    icon: React.ReactNode;
    activeWhen?: (pathname: string) => boolean;
  }>;
}

const roleLinksMap: Record<
  Role,
  DashboardNavItem[]
> = {
  admin: [
    {
      label: "Dashboard",
      href: "/admin-dashboard",
      icon: <LayoutDashboard className="h-5 w-5 shrink-0 text-gray-700" />,
    },

    {
      label: "User Profile",
      href: "/user-profile",
      icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Students",
      icon: <IconUsers className="h-5 w-5 shrink-0 text-gray-700" />,
      children: [
        {
          label: "Student Enrollment",
          href: "/create-user",
          icon: <UserPlus className="h-5 w-5 shrink-0 text-gray-700" />,
        },
        {
          label: "Student Record",
          href: "/student-list",
          icon: <BookOpenText className="h-5 w-5 shrink-0 text-gray-700" />,
        },
        {
          label: "Registrations",
          href: "/admin-dashboard/registrations",
          icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" />,
          activeWhen: (pathname) =>
            [
              "/admin-dashboard/registrations",
              "/admin-dashboard/new-registration",
              "/admin-dashboard/workshop-registration",
              "/admin-dashboard/competition-registration",
              "/admin-dashboard/renewal",
            ].some((path) => pathname.startsWith(path)),
        },
      ],
    },
    {
      label: "Lead Management",
      icon: <FilePen className="h-5 w-5 shrink-0 text-gray-700" />,
      children: [
        {
          label: "Trial Availability",
          href: "/admin-dashboard/trial-availability",
          icon: <CalendarDays className="h-5 w-5 shrink-0 text-gray-700" />,
        },
        {
          label: "Enquire form",
          href: "/enquire-form",
          icon: <FilePen className="h-5 w-5 shrink-0 text-gray-700" />,
        },
      ],
    },
    {
      label: "Content & Media",
      icon: <Images className="h-5 w-5 shrink-0 text-gray-700" />,
      children: [
        {
          label: "Student Media",
          href: "/media",
          icon: <Clapperboard className="h-5 w-5 shrink-0 text-gray-700" />,
        },
        {
          label: "Gallery Management",
          href: "/admin-dashboard/photo-upload",
          icon: <Images className="h-5 w-5 shrink-0 text-gray-700" />,
        },
      ],
    },

    {
      label: "Users",
      icon: <UserLock className="h-5 w-5 shrink-0 text-gray-700" />,
      children: [
        {
          label: "Admins",
          href: "/admin-dashboard/access-control?role=admin",
          icon: <UserLock className="h-5 w-5 shrink-0 text-gray-700" />,
          activeWhen: (pathname) =>
            pathname === "/admin-dashboard/access-control" &&
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("role") === "admin",
        },
        {
          label: "Students",
          href: "/admin-dashboard/access-control?role=student",
          icon: <IconUsers className="h-5 w-5 shrink-0 text-gray-700" />,
          activeWhen: (pathname) =>
            pathname === "/admin-dashboard/access-control" &&
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("role") === "student",
        },
        {
          label: "Sales",
          href: "/admin-dashboard/access-control?role=sales",
          icon: <UserCheck className="h-5 w-5 shrink-0 text-gray-700" />,
          activeWhen: (pathname) =>
            pathname === "/admin-dashboard/access-control" &&
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("role") === "sales",
        },
        {
          label: "Marketing",
          href: "/admin-dashboard/access-control?role=marketing",
          icon: <UserCog className="h-5 w-5 shrink-0 text-gray-700" />,
          activeWhen: (pathname) =>
            pathname === "/admin-dashboard/access-control" &&
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("role") === "marketing",
        },
      ],
    },
    {
      label: "Logout",
      href: "/login",
      icon: <LogOut className="h-5 w-5 shrink-0 text-gray-700" />,
    },
  ],
  trainer: [
    {
      label: "Dashboard",
      href: "/trainer-dashboard",
      icon: <LayoutDashboard className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "User Profile",
      href: "/user-profile",
      icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Student Record",
      href: "/student-list",
      icon: <BookOpenText className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Enquire form",
      href: "/enquire-form",
      icon: <FilePen className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Student Media",
      href: "/media",
      icon: <Clapperboard className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Logout",
      href: "/login",
      icon: <LogOut className="h-5 w-5 shrink-0 text-gray-700" />,
    },
  ],
  student: [
    {
      label: "Dashboard",
      href: "/student-dashboard",
      icon: <LayoutDashboard className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "User Profile",
      href: "/user-profile",
      icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" />,
    },
    {
      label: "Media",
      href: "/student-dashboard/media",
      icon: <Clapperboard className="h-5 w-5 shrink-0 gradient-text" />,
    },
    {
      label: "Logout",
      href: "/login",
      icon: <LogOut className="h-5 w-5 shrink-0 text-gray-700" />,
    },
  ],
  sales: [
    { label: "Dashboard", href: "/sales-dashboard", icon: <LayoutDashboard className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "User Profile", href: "/user-profile", icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "Trial Availability", href: "/admin-dashboard/trial-availability", icon: <CalendarDays className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "Enquire form", href: "/enquire-form", icon: <FilePen className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "Logout", href: "/login", icon: <LogOut className="h-5 w-5 shrink-0 text-gray-700" /> },
  ],
  marketing: [
    { label: "Dashboard", href: "/marketing-dashboard", icon: <LayoutDashboard className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "User Profile", href: "/user-profile", icon: <IconUserBolt className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "Enquire form", href: "/enquire-form", icon: <FilePen className="h-5 w-5 shrink-0 text-gray-700" /> },
    { label: "Logout", href: "/login", icon: <LogOut className="h-5 w-5 shrink-0 text-gray-700" /> },
  ],
};

export default function DashboardLayout({
  role,
  name,
  children,
  linkOverrides,
}: DashboardLayoutProps) {
  const [open, setOpen] = useState(() => {
    if (typeof window !== "undefined") {
      const savedOpen = localStorage.getItem("sidebarOpen");
      return savedOpen !== null ? JSON.parse(savedOpen) : true;
    }
    return true;
  });

  const [profileImage, setProfileImage] = useState<string>(DEFAULT_PROFILE_IMAGE);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | undefined>(name);
  const { user } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const openRef = useRef(open);
  const profileMenuRef = useReactRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const activeGroup = roleLinksMap[role].find((item) =>
      item.children?.some(
        (child) =>
          (child.activeWhen?.(pathname) ?? false) || pathname === child.href,
      ),
    );
    if (activeGroup) {
      setExpandedGroups((current) => ({
        ...current,
        [activeGroup.label]: true,
      }));
    }
  }, [pathname, role]);

  useEffect(() => {
    if (openRef.current !== open) {
      localStorage.setItem("sidebarOpen", JSON.stringify(open));
      openRef.current = open;
    }
  }, [open]);

  useEffect(() => {
    setDisplayName(name);
  }, [name]);

  useEffect(() => {
    const fetchProfileData = async () => {
      if (typeof window === "undefined" || !user) return;

      const currentUser = user;
      if (currentUser) {
        try {
          // Set email from Firebase auth
          setProfileEmail(currentUser.email);

          let collectionName = "";
          switch (role) {
            case "admin":
              collectionName = "admins";
              break;
            case "trainer":
              collectionName = "trainers";
              break;
            case "student":
              collectionName = "students";
              break;
            case "sales":
            case "marketing":
              collectionName = role;
              break;
            default:
              collectionName = "students";
          }

          let userDoc = await getDoc(doc(db, collectionName, currentUser.uid));
          if (!userDoc.exists()) {
            const matchingUsers = await getDocs(
              query(
                collection(db, collectionName),
                where("uid", "==", currentUser.uid),
              ),
            );
            if (!matchingUsers.empty) userDoc = matchingUsers.docs[0];
          }
          const data = userDoc.exists() ? userDoc.data() : {};

          setProfileImage(
            getProfileImageUrl(
              data.profileimage || data.imageUrls?.[0] || data.imageUrl,
            ) || DEFAULT_PROFILE_IMAGE,
          );
          if (data.email) setProfileEmail(data.email);

          const documentName =
            data.name || data.displayName || data.username || data.fullName;
          if (documentName) setDisplayName(documentName);
        } catch (error) {
          console.error("Error fetching profile data:", error);
        }
      }
    };

    fetchProfileData();
  }, [role, user]);

  // Close profile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const links = roleLinksMap[role];
  const router = useRouter();

  const handleLogout = useCallback(async () => {
    try {
      if (!auth) {
        throw new Error("Firebase Auth is not initialized.");
      }

      await clearServerAuthSession();
      await signOut(auth);
      if (typeof window !== "undefined") {
        localStorage.removeItem("userRole");
      }
      router.push("/");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  }, [router]);

  const getDisplayText = (): string => {
    return displayName || name || "";
  };

  const linksWithHandlers = useMemo(() => {
    return links.map((link) => {
      const base =
        link.label === "Logout"
          ? { ...link, href: "/login", onClick: handleLogout }
          : link;
      const override = linkOverrides?.[link.label] || {};
      return { ...base, ...override };
    });
  }, [links, handleLogout, linkOverrides, open, displayName, name]);

  return (
    <div
      className={cn(
        "flex w-full flex-1 flex-col mt-0 overflow-hidden bg-white md:flex-row ",
        "min-h-screen",
      )}
    >
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="bg-white shadow-lg">
          <div className="flex h-full flex-col">
            <div className="flex-none pt-2 bg-white">
              {open ? (
                <Logo setOpen={setOpen} />
              ) : (
                <LogoIcon setOpen={setOpen} />
              )}
              {open && (
                <div className="mt-2 px-3 py-2 w-full text-center bg-red-800 text-xs font-semibold text-white uppercase tracking-wider rounded-lg">
                  {role === "admin"
                    ? "Admin Panel"
                    : role === "trainer"
                      ? "Trainer Panel"
                      : role === "sales"
                        ? "Sales Panel"
                        : role === "marketing"
                          ? "Marketing Panel"
                          : "Student Panel"}
                </div>
              )}
            </div>

            <div
              className={cn(
                "flex-1 mt-2 hide-scrollbar",
                open
                  ? "overflow-x-hidden overflow-y-auto"
                  : "overflow-visible",
              )}
            >
              <div className="flex flex-col gap-2 pb-4">
                {linksWithHandlers.map((link, idx) => {
                  if (link.children) {
                    const isGroupActive = link.children.some(
                      (child) =>
                        (child.activeWhen?.(pathname) ?? false) ||
                        pathname === child.href,
                    );
                    const isExpanded = expandedGroups[link.label] ?? false;

                    return (
                      <div
                        key={link.label}
                        className="relative"
                        onMouseEnter={() => !open && setHoveredGroup(link.label)}
                        onMouseLeave={() => setHoveredGroup(null)}
                        onFocus={() => !open && setHoveredGroup(link.label)}
                        onBlur={(event) => {
                          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                            setHoveredGroup(null);
                          }
                        }}
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            if (!open) setOpen(true);
                            else {
                              setExpandedGroups((current) => ({
                                [link.label]: !isExpanded,
                              }));
                            }
                          }}
                          className={cn(
                            "group/nav relative flex w-full items-center rounded-md py-2 text-left transition-colors duration-200 hover:bg-gray-100",
                            open ? "justify-start gap-2 pl-3 pr-2" : "justify-center",
                            isGroupActive && "text-[#B13133]",
                          )}
                        >
                          <span
                            className={cn(
                              "shrink-0 [&>svg]:h-5 [&>svg]:w-5",
                              isGroupActive
                                ? "[&>svg]:text-[#B13133]"
                                : "[&>svg]:text-gray-700",
                            )}
                          >
                            {link.icon}
                          </span>
                          {open && (
                            <>
                              <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-left text-[15px] text-gray-700 group-hover/nav:text-[#B13133]">
                                {link.label}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 shrink-0 text-gray-600 transition-transform duration-200 ease-in-out",
                                  isExpanded && "rotate-180",
                                )}
                              />
                            </>
                          )}
                        </button>
                        <AnimatePresence initial={false}>
                          {open && isExpanded && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2, ease: "easeInOut" }}
                              className="ml-4 overflow-hidden border-l border-gray-200 pl-2"
                            >
                              <div className="flex flex-col gap-1 py-1">
                                {link.children.map((child) => (
                                  <SidebarLink key={child.href} link={child} />
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        <AnimatePresence>
                          {!open && hoveredGroup === link.label && (
                            <motion.div
                              initial={{ opacity: 0, x: -6, scale: 0.98 }}
                              animate={{ opacity: 1, x: 0, scale: 1 }}
                              exit={{ opacity: 0, x: -6, scale: 0.98 }}
                              transition={{ duration: 0.15, ease: "easeOut" }}
                              className="absolute left-full top-0 z-[60] ml-2 w-56 rounded-lg border border-gray-200 bg-white p-2 shadow-xl"
                            >
                              <div className="mb-1 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                {link.label}
                              </div>
                              <div className="flex flex-col gap-1">
                                {link.children.map((child) => {
                                  const isChildActive =
                                    (child.activeWhen?.(pathname) ?? false) ||
                                    pathname === child.href;
                                  return (
                                    <Link
                                      key={child.href}
                                      href={child.href}
                                      prefetch={
                                        child.href === "/admin-dashboard/trial-availability" ||
                                        child.href === "/enquire-form" ||
                                        child.href === "/admin-dashboard/assign-trainer"
                                          ? false
                                          : undefined
                                      }
                                      onClick={() => setHoveredGroup(null)}
                                      className={cn(
                                        "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-red-50 hover:text-[#B13133]",
                                        isChildActive
                                          ? "bg-red-200 font-semibold text-[#B13133]"
                                          : "text-gray-700",
                                      )}
                                    >
                                      {child.icon}
                                      <span className="whitespace-nowrap">
                                        {child.label}
                                      </span>
                                    </Link>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  }

                  if (link.href) {
                    return (
                      <SidebarLink key={idx} link={{ ...link, href: link.href }} />
                    );
                  }
                  return null;
                })}
              </div>
            </div>

            <div className="flex-none bg-white pt-2 pb-2">
              <div className="relative" ref={profileMenuRef}>
                <button
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className={cn(
                    "flex items-center group/bottom-sidebar w-full p-1 rounded-lg hover:bg-gray-100 transition-colors text-left",
                    open ? "justify-start gap-2 pl-3" : "justify-center",
                  )}
                >
                  <div className="flex items-center justify-center gap-2">
                    {profileImage ? (
                      <Image
                        src={getProfileImageThumbnailUrl(profileImage, 28)}
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                        width={28}
                        height={28}
                        alt="User Profile"
                        unoptimized
                      />
                    ) : (
                      <div className="h-7 w-7 shrink-0 rounded-full bg-gray-200 flex items-center justify-center text-gray-700 font-medium">
                        {getDisplayText()?.charAt(0).toUpperCase() ||
                          role.charAt(0).toUpperCase()}
                      </div>
                    )}
                    {open && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="text-md font-bold"
                      >
                        {getDisplayText() ||
                          (role === "admin"
                            ? "Admin"
                            : role === "trainer"
                              ? "Trainer"
                              : "Student")}
                      </motion.span>
                    )}
                  </div>
                </button>

                {showProfileMenu && (
                  <div className="absolute bottom-full mb-2 left-0 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
                    <div className="bg-gradient-to-r from-red-700 to-red-800 p-3 text-white">
                      <div className="flex items-center gap-3">
                        {profileImage ? (
                          <Image
                            src={getProfileImageThumbnailUrl(profileImage, 48)}
                            className="h-12 w-12 rounded-full border-2 border-white object-cover"
                            width={48}
                            height={48}
                            alt="User Profile"
                            unoptimized
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white bg-opacity-20 text-lg font-bold text-white">
                            {getDisplayText()?.charAt(0).toUpperCase() ||
                              role.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold">
                            {getDisplayText() ||
                              (role === "admin"
                                ? "Admin"
                                : role === "trainer"
                                  ? "Trainer"
                                  : "Student")}
                          </h3>
                          <p className="truncate text-xs text-white text-opacity-80">
                            {profileEmail || "No email"}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="p-2">
                      <Link
                        href="/user-profile"
                        className="flex w-full items-center gap-2 rounded-lg p-3 text-sm transition-colors hover:bg-gray-50"
                        onClick={() => setShowProfileMenu(false)}
                      >
                        <IconUserBolt className="h-4 w-4 text-gray-600" />
                        My Profile
                      </Link>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleLogout();
                          setShowProfileMenu(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg p-3 text-left text-sm transition-colors hover:bg-gray-50"
                      >
                        <LogOut className="h-4 w-4 text-gray-600" />
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </SidebarBody>
      </Sidebar>
      <div className="flex min-w-0 flex-1">
        <div
          className={`flex h-full min-w-0 w-full flex-1 flex-col bg-white transition-all duration-200 ease-out ${open ? "md:pl-[250px]" : "md:pl-[60px]"}`}
        >
          {/* Mobile-only header */}
          <div className="md:hidden flex items-center justify-between px-4 py-2 bg-white border-b border-gray-200 shadow-sm">
            <div className="flex items-center space-x-3">
              <button
                onClick={() => setOpen(!open)}
                className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                aria-label="Toggle sidebar"
              >
                <Menu className="h-6 w-6 text-gray-700" />
              </button>
              <span className="text-lg font-semibold text-gray-800">
                Dashboard
              </span>
            </div>
            <Link href="/user-profile">
              <div className="relative" ref={profileMenuRef}>
                <button
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className="flex items-center space-x-2"
                >
                  {profileImage ? (
                    <Image
                      src={getProfileImageThumbnailUrl(profileImage, 32)}
                      className="h-8 w-8 rounded-full object-cover"
                      width={32}
                      height={32}
                      alt="User Profile"
                      unoptimized
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-700 font-medium">
                      {getDisplayText()?.charAt(0).toUpperCase() ||
                        role.charAt(0).toUpperCase()}
                    </div>
                  )}
                </button>
              </div>
            </Link>
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

interface LogoProps {
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const Logo: React.FC<LogoProps> = ({ setOpen }) => {
  return (
    <div className="relative z-20 flex items-center justify-between w-full py-1   text-sm font-normal text-black">
      <Link href="/" className="flex items-center space-x-2 mt-4">
        <Image
          src={logo}
          width={150}
          height={60}
          alt="Cyborg Robotics Academy"
          className="h-7 w-auto"
        />
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="font-semibold text-black whitespace-pre-wrap"
        >
          Cyborg Robotics Academy
        </motion.span>
      </Link>
      <div className=" bg-white shadow-md rounded-lg border border-gray-100 ">
        <PanelRightOpen
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }}
        />
      </div>
    </div>
  );
};

interface LogoIconProps {
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const LogoIcon: React.FC<LogoIconProps> = ({ setOpen }) => {
  return (
    <div className="relative z-20 flex flex-col items-center justify-between w-full py-1 text-sm font-normal text-black">
      <div className=" bg-white shadow-md rounded-lg mb-3 border border-gray-100">
        <PanelRightClose
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
        />
      </div>
      <Link href="/" className="flex items-center space-x-2">
        <Image
          src={logo}
          width={150}
          height={50}
          alt="Cyborg Robotics Academy"
          className="h-7 w-12"
        />
      </Link>
    </div>
  );
};
