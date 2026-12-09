"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { CalendarRange, LogOut, UserRound } from "lucide-react";
import {
  DEFAULT_PROFILE_IMAGE,
  getProfileImageThumbnailUrl,
} from "@/lib/profile-image-url";
import { authReady } from "@/lib/firebase";
import { clearServerAuthSession } from "@/lib/server-auth-session";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AdminDashboardHeaderProps {
  adminName: string;
  currentDateTime: Date;
  profileImage: string | null;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  searchControl: ReactNode;
  exportAction: ReactNode;
  refreshAction: ReactNode;
}

const dashboardTabs = [
  "Overview",
  "Leads",
  "Attendance",
  "Enrollments",
] as const;
export type DashboardTab = (typeof dashboardTabs)[number];

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const getGreeting = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

function Avatar({
  src,
  className = "",
}: {
  src: string | null;
  className?: string;
}) {
  const imageSrc = getProfileImageThumbnailUrl(
    src || DEFAULT_PROFILE_IMAGE,
    40,
  );
  const isCloudinaryImage = imageSrc.includes("res.cloudinary.com");

  return (
    <span
      className={`relative block size-full overflow-hidden rounded-full bg-slate-100 ${className}`}
    >
      <Image
        src={imageSrc}
        alt=""
        fill
        sizes="44px"
        className="object-cover"
        unoptimized={isCloudinaryImage}
      />
    </span>
  );
}

export default function AdminDashboardHeader({
  adminName,
  currentDateTime,
  profileImage,
  activeTab,
  onTabChange,
  searchControl,
  exportAction,
  refreshAction,
}: AdminDashboardHeaderProps) {
  const router = useRouter();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const greeting = getGreeting(currentDateTime.getHours());

  const handleSignOut = async () => {
    try {
      const auth = await authReady;
      if (!auth) {
        throw new Error("Firebase Auth is not initialized.");
      }

      await clearServerAuthSession();
      await signOut(auth);
      localStorage.removeItem("userRole");
      router.push("/");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    const last = dashboardTabs.length - 1;
    const nextIndexByKey: Record<string, number> = {
      ArrowRight: currentIndex === last ? 0 : currentIndex + 1,
      ArrowLeft: currentIndex === 0 ? last : currentIndex - 1,
      Home: 0,
      End: last,
    };
    const nextIndex = nextIndexByKey[event.key];
    if (nextIndex === undefined) return;

    event.preventDefault();
    onTabChange(dashboardTabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus({ preventScroll: true });
  };

  return (
    <>
      <header
        id="admin-dashboard-header"
        className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.12)] sm:px-6"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="min-w-0 md:flex-[0_1_42%]">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-[#172033] sm:text-3xl md:text-[28px] md:leading-9">
              {greeting}, {adminName || "there"}!
            </h1>
            <p className="mt-1 text-pretty text-[15px] leading-6 text-slate-500">
              Here&apos;s what&apos;s happening at your academy today.
            </p>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center md:max-w-[58%] md:justify-between md:gap-3">
            <div className="relative min-w-0 flex-1 md:max-w-none xl:max-w-[320px]">
              {searchControl}
            </div>
            <div className="flex shrink-0 items-center gap-2 md:ml-auto">
              {exportAction}
              {refreshAction}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${adminName || "Admin"} profile menu`}
                    className="size-11 shrink-0 rounded-full p-[3px] ring-1 ring-slate-200 transition-shadow hover:ring-2 hover:ring-[#8F2028]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F2028] focus-visible:ring-offset-2 data-[state=open]:ring-2 data-[state=open]:ring-[#8F2028] motion-reduce:transition-none"
                  >
                    <Avatar src={profileImage} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={10}
                  className="w-64 rounded-2xl border-0 bg-white p-1.5 text-slate-800 shadow-xl ring-1 ring-slate-200/80"
                >
                  <DropdownMenuLabel className="px-3 py-3 font-normal">
                    <div className="flex items-center gap-3">
                      <span className="block size-10 shrink-0">
                        <Avatar src={profileImage} className="ring-1 ring-slate-200" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[#172033]">
                          {adminName || "Admin"}
                        </span>
                        <span className="mt-0.5 inline-flex items-center rounded-full bg-[#8F2028]/10 px-2 py-0.5 text-xs font-medium text-[#8F2028]">
                          Administrator
                        </span>
                      </span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-slate-100" />
                  <DropdownMenuItem asChild>
                    <Link
                      href="/user-profile"
                      className="min-h-11 cursor-pointer gap-2.5 rounded-xl px-3 text-sm font-medium text-slate-700 focus:bg-slate-100 focus:text-[#172033]"
                    >
                      <UserRound aria-hidden="true" className="size-4 text-slate-500" />
                      User profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void handleSignOut()}
                    className="min-h-11 cursor-pointer gap-2.5 rounded-xl px-3 text-sm font-medium text-red-700 focus:bg-red-50 focus:text-red-800"
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      <nav
        aria-label="Dashboard"
        className="mt-4 flex min-w-0 items-center justify-between gap-3"
      >
        {/* Segmented control */}
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="min-w-0 overflow-x-auto rounded-xl bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex min-w-max items-center gap-1">
            {dashboardTabs.map((tab, index) => {
              const isActive = activeTab === tab;

              return (
                <button
                  key={tab}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`dashboard-tab-${tab.toLowerCase()}`}
                  aria-selected={isActive}
                  aria-controls="admin-dashboard-tab-panel"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => onTabChange(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`flex min-h-10 shrink-0 items-center rounded-lg px-3.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F2028] motion-reduce:transition-none sm:px-5 ${
                    isActive
                      ? "bg-white text-[#8F2028] shadow-sm ring-1 ring-slate-200/80"
                      : "text-slate-600 hover:bg-white/60 hover:text-[#172033]"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        <div className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium tabular-nums text-slate-700 ring-1 ring-slate-200/80">
          <CalendarRange aria-hidden="true" className="size-4 text-[#8F2028]" />
          <time dateTime={currentDateTime.toISOString()}>
            {dateFormatter.format(currentDateTime)}
          </time>
        </div>
      </nav>
    </>
  );
}
