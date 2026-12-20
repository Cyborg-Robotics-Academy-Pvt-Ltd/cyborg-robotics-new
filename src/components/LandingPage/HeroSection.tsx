"use client";

import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import {
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Star,
  Trophy,
  UserRound,
  Users,
  Wifi,
  XCircle,
  Play,
  MoreHorizontal,
  Send,
  MessageCircle,
  Heart,
  HeartIcon,
  Bot,
  Pause,
  Volume2,
  VolumeX,
  X,
  Search,
  UsersRound,
  Signpost,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import Modal from "@/components/ui/Modal";
import { Input } from "@/components/ui/input";
import Image from "next/image";
import { getDefaultTrialSlots } from "@/lib/trial-availability";
import type { TrialAvailabilityOverrides } from "@/lib/trial-availability";
import { track } from "@vercel/analytics";

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

type TrialMode = "online" | "offline";
type Step = 1 | 2;
type ManagedTrialBooking = {
  id: string;
  studentName: string;
  trialDate: string | null;
  trialTime: string | null;
  trialMode: TrialMode;
  locationId: string | null;
  locationName: string;
  status: string;
};

function trackMetaLead() {
  const pixelWindow = window as Window & {
    fbq?: (...args: unknown[]) => void;
  };
  pixelWindow.fbq?.("track", "Lead", { content_name: "Free Trial" });
}

function trackFreeTrialPopupOpened() {
  const pixelWindow = window as Window & {
    fbq?: (...args: unknown[]) => void;
  };
  pixelWindow.fbq?.("trackCustom", "FreeTrialPopupOpened", {
    content_name: "Free Trial Registration",
  });
}

interface TrialLocation {
  id: string;
  name: string;
  shortName: string;
  address: string;
  lat: number;
  lng: number;
  offlineSlots: string[];
  offlineDaysClosed: number[];
}

interface GeocodedLocation {
  lat: number;
  lng: number;
  displayName: string;
}

interface LocationSuggestion extends GeocodedLocation {
  id: string;
}

/* -------------------------------------------------------------------------- */
/* FORM                                                                       */
/* -------------------------------------------------------------------------- */

const initialForm = {
  studentName: "",
  dateOfBirth: "",
  age: "",
  contactNumber: "",
  email: "",
  programInterest: "",
  referralSource: "",
  location: "",
};

const PROGRAM_INTEREST_OPTIONS = [
  "Year Long Course",
  "Regular Classes",
  "Competition",
  "Camp",
  "Workshop",
] as const;

const REFERRAL_SOURCE_OPTIONS = [
  "Facebook",
  "Instagram",
  "Google Search",
  "Friend / Family",
  "walk-in / Signboard",
] as const;

const REFERRAL_SOURCE_ICONS = {
  Facebook: "/assets/social-icons/Facebook.webp",
  Instagram: "/assets/social-icons/instagram.webp",
  "Google Search": "/assets/social-icons/Google1.png",
  "Friend / Family": UsersRound,
  "walk-in / Signboard": MapPin,
} satisfies Record<(typeof REFERRAL_SOURCE_OPTIONS)[number], string | LucideIcon>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* -------------------------------------------------------------------------- */
/* ONLINE CONFIG                                                              */
/* -------------------------------------------------------------------------- */

const ONLINE_CONFIG = {
  slots: ["18:00"],
  daysClosed: [2],
};

/* -------------------------------------------------------------------------- */
/* OFFLINE CENTERS                                                            */
/* -------------------------------------------------------------------------- */

const LOCATIONS: TrialLocation[] = [
  {
    id: "kalyani-nagar",
    name: "Cyborg Robotics – Kalyani Nagar, Pune",
    shortName: "Kalyani Nagar, Pune",
    address: "Kalyani Nagar, Pune, Maharashtra",
    lat: 18.5486,
    lng: 73.9027,
    offlineSlots: ["10:00", "18:00"],
    offlineDaysClosed: [],
  },
  {
    id: "kharadi",
    name: "Cyborg Robotics – Kharadi, Pune",
    shortName: "Kharadi, Pune",
    address: "Kharadi, Pune, Maharashtra",
    lat: 18.5511,
    lng: 73.9477,
    offlineSlots: ["10:00", "18:00"],
    offlineDaysClosed: [],
  },
  {
    id: "magarpatta",
    name: "Cyborg Robotics – Magarpatta, Pune",
    shortName: "Magarpatta, Pune",
    address: "Magarpatta, Pune, Maharashtra",
    lat: 18.5134,
    lng: 73.927,
    offlineSlots: ["10:00", "18:00"],
    offlineDaysClosed: [],
  },
];

function getPickerLocationId(
  trialMode: TrialMode,
  storedLocationId: string | null,
) {
  if (trialMode !== "offline") return null;

  const matchingLocation = LOCATIONS.find(
    (location) =>
      location.id === storedLocationId ||
      location.id === storedLocationId?.replace(/-pune$/, ""),
  );

  // Older booking IDs include the city suffix; the form's picker uses short IDs.
  return matchingLocation?.id ?? LOCATIONS[0]?.id ?? null;
}

/*
 * <= 20 km from the nearest center => OFFLINE
 * > 20 km => ONLINE
 */
const MAX_OFFLINE_DISTANCE_KM = 20;

/* -------------------------------------------------------------------------- */
/* TRIAL VISIT OPTIONS                                                        */
/* -------------------------------------------------------------------------- */

const TRIAL_VISIT_OPTIONS: { id: string; label: React.ReactNode }[] = [
  {
    id: "kalyani-nagar",
    label: (
      <>
        <strong>Strongly Recommended:</strong> Free Trial at{" "}
        <strong>Kalyani Nagar HQ + Assessment &amp; Counselling</strong> to find
        the right program for your child. Post trial you can then choose your
        preferred location and learning mode.
      </>
    ),
  },
  {
    id: "unable-to-visit-hq",
    label: (
      <>
        We are unable to visit HQ. Please <strong>suggest another</strong>{" "}
        possibility.
      </>
    ),
  },
];

/* -------------------------------------------------------------------------- */
/* HERO STATS                                                                 */
/* -------------------------------------------------------------------------- */

const STATS = [
  { icon: Users, value: "2,500+", label: "Students" },
  { icon: Trophy, value: "50+", label: "Competitions Participated" },
  { icon: GraduationCap, value: "25+", label: "Expert Mentors" },
  { icon: Star, value: "4.9/5", label: "Parent Rating" },
];

/* -------------------------------------------------------------------------- */
/* DISTANCE                                                                   */
/* -------------------------------------------------------------------------- */

function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestLocation(
  userLat: number,
  userLng: number,
  locations: TrialLocation[],
) {
  if (!locations.length) return null;

  let nearest = locations[0];

  let nearestDistance = getDistanceKm(
    userLat,
    userLng,
    nearest.lat,
    nearest.lng,
  );

  for (const location of locations.slice(1)) {
    const distance = getDistanceKm(
      userLat,
      userLng,
      location.lat,
      location.lng,
    );

    if (distance < nearestDistance) {
      nearest = location;
      nearestDistance = distance;
    }
  }

  return {
    location: nearest,
    distanceKm: nearestDistance,
  };
}

/* -------------------------------------------------------------------------- */
/* DATE HELPERS                                                               */
/* -------------------------------------------------------------------------- */

function toLocalISODate(date: Date | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function calculateAge(dateOfBirth: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return null;

  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const birthDate = new Date(year, month - 1, day);

  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day)
  ) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

function getMinBookableDate() {
  const date = new Date();

  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + 1);

  return date;
}

function formatTrialTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/* -------------------------------------------------------------------------- */
/* COMPONENT                                                                  */
/* -------------------------------------------------------------------------- */

const HeroSection = ({ openRequest = 0 }: { openRequest?: number }) => {
  /* ------------------------------------------------------------------------ */
  /* DIALOG / STEP                                                            */
  /* ------------------------------------------------------------------------ */

  const [open, setOpen] = useState(openRequest > 0);
  const hasTrackedPopupOpenRef = useRef(false);
  const [step, setStep] = useState<Step>(1);

  /* ------------------------------------------------------------------------ */
  /* FORM                                                                     */
  /* ------------------------------------------------------------------------ */

  const [form, setForm] = useState(initialForm);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [isManualSchedule, setIsManualSchedule] = useState(false);
  const [requestedTrialDate, setRequestedTrialDate] = useState("");
  const [requestedTrialTime, setRequestedTrialTime] = useState("");
  const [visibleMonth, setVisibleMonth] = useState(getMinBookableDate);
  const [availabilityOverrides, setAvailabilityOverrides] =
    useState<TrialAvailabilityOverrides>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const reelVideoRef = useRef<HTMLVideoElement>(null);
  const reelTimeRemainingRef = useRef<HTMLSpanElement>(null);
  const reelProgressRef = useRef<HTMLDivElement>(null);
  const reelProgressThumbRef = useRef<HTMLDivElement>(null);
  const reelCurrentTimeRef = useRef(0);
  const [reelDuration, setReelDuration] = useState(0);
  const [isHeroVisible, setIsHeroVisible] = useState(false);
  const [isReelPlaying, setIsReelPlaying] = useState(false);
  const [isReelMuted, setIsReelMuted] = useState(true);
  useEffect(() => {
    const video = reelVideoRef.current;
    if (!video) return;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(video.duration)) {
        setReelDuration(video.duration);
      }
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    if (open || !isHeroVisible) {
      video.pause();
      setIsReelPlaying(false);
    } else {
      // Attempt playback with sound when the hero enters view.
      if (!video.paused) return;
      video.muted = false;
      setIsReelMuted(false);
      video
        .play()
        .then(() => setIsReelPlaying(true))
        .catch(() => setIsReelPlaying(false));
    }

    return () =>
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
  }, [open, isHeroVisible]);
  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const s = Math.floor(seconds);
    const m = Math.floor(s / 60);
    const remSec = s % 60;
    return `${m}:${remSec.toString().padStart(2, "0")}`;
  };
  const updateReelPosition = (video: HTMLVideoElement) => {
    reelCurrentTimeRef.current = video.currentTime;
    const progress = video.duration
      ? (video.currentTime / video.duration) * 100
      : 0;

    if (reelTimeRemainingRef.current) {
      reelTimeRemainingRef.current.textContent = formatTime(
        video.duration - video.currentTime,
      );
    }
    if (reelProgressRef.current) {
      reelProgressRef.current.style.width = `${progress}%`;
    }
    if (reelProgressThumbRef.current) {
      reelProgressThumbRef.current.style.left = `${progress}%`;
    }
  };
  const handleReelSeek = (event: React.MouseEvent<HTMLDivElement>) => {
    const video = reelVideoRef.current;
    if (!video || !video.duration) return;

    const bar = event.currentTarget;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(
      Math.max((event.clientX - rect.left) / rect.width, 0),
      1,
    );

    video.currentTime = ratio * video.duration;
    updateReelPosition(video);
  };
  const toggleReelPlayback = () => {
    const video = reelVideoRef.current;
    if (!video) return;

    // A tap on an autoplaying, muted reel enables its sound.
    if (!video.paused && video.muted) {
      video.muted = false;
      video.dataset.userEnabledAudio = "true";
      setIsReelMuted(false);
      return;
    }

    if (video.paused) {
      video.muted = false;
      video.dataset.userEnabledAudio = "true";
      setIsReelMuted(false);
      video
        .play()
        .then(() => setIsReelPlaying(true))
        .catch(() => setIsReelPlaying(false));
    } else {
      video.pause();
      setIsReelPlaying(false);
    }
  };
  const toggleReelMute = () => {
    const video = reelVideoRef.current;
    if (!video) return;

    video.muted = !video.muted;
    if (!video.muted) video.dataset.userEnabledAudio = "true";
    setIsReelMuted(video.muted);

    if (video.paused && isHeroVisible && !open) {
      video
        .play()
        .then(() => setIsReelPlaying(true))
        .catch(() => {});
    }
  };
  /* ------------------------------------------------------------------------ */
  /* LOCATION / MODE                                                          */
  /* ------------------------------------------------------------------------ */

  const [trial, setTrial] = useState<TrialMode>("online");

  const [locationId, setLocationId] = useState<string | null>(null);

  const [detectedLocation, setDetectedLocation] =
    useState<GeocodedLocation | null>(null);

  const [locationLoading, setLocationLoading] = useState(false);
  const [locationVerified, setLocationVerified] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<
    LocationSuggestion[]
  >([]);
  const [locationSuggestionsOpen, setLocationSuggestionsOpen] = useState(false);

  const locationRequestIdRef = useRef(0);
  const locationSearchAbortRef = useRef<AbortController | null>(null);

  const locationDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  /* ------------------------------------------------------------------------ */
  /* CONTINUE-AFTER-TRIAL CENTER PREFERENCE                                  */
  /* ------------------------------------------------------------------------ */

  const [preferredCenter, setPreferredCenter] = useState<string | null>(null);
  const [preferredCenterError, setPreferredCenterError] = useState("");

  /* ------------------------------------------------------------------------ */
  /* API STATE                                                                */
  /* ------------------------------------------------------------------------ */

  const [leadId, setLeadId] = useState<string | null>(null);
  const [manageBookingOpen, setManageBookingOpen] = useState(false);
  const [manageEmail, setManageEmail] = useState("");
  const [manageCode, setManageCode] = useState("");
  const [manageCodeSent, setManageCodeSent] = useState(false);
  const [manageError, setManageError] = useState(false);
  const [manageToken, setManageToken] = useState<string | null>(null);
  const [managedBookings, setManagedBookings] = useState<ManagedTrialBooking[]>([]);
  const [selectedManagedBooking, setSelectedManagedBooking] =
    useState<ManagedTrialBooking | null>(null);
  const [manageMessage, setManageMessage] = useState("");
  const [manageBusy, setManageBusy] = useState(false);
  const [calendarConnecting, setCalendarConnecting] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof typeof initialForm, string>>
  >({});

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [successOpen, setSuccessOpen] = useState(false);
  const [successTitle, setSuccessTitle] = useState("Thank You !!");
  const [successMessage, setSuccessMessage] = useState("");
  const [calendarBooking, setCalendarBooking] = useState<{ id: string; token: string } | null>(null);
  const [calendarConnectMessage, setCalendarConnectMessage] = useState("");

  /* ------------------------------------------------------------------------ */
  /* UI                                                                       */
  /* ------------------------------------------------------------------------ */

  const sectionRef = useRef<HTMLElement>(null);
  const [showTrialOverlayText, setShowTrialOverlayText] = useState(false);

  const minBookableDate = useMemo(() => getMinBookableDate(), []);
  const calendarMinBookableDate = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return trial === "offline" && (today.getDay() === 0 || today.getDay() === 6)
      ? today
      : minBookableDate;
  }, [minBookableDate, trial]);

  /* ------------------------------------------------------------------------ */
  /* SELECTED CENTER                                                          */
  /* ------------------------------------------------------------------------ */

  const selectedLocation = useMemo(() => {
    if (trial !== "offline" || !locationId) return null;

    return LOCATIONS.find((location) => location.id === locationId) ?? null;
  }, [trial, locationId]);

  /* ------------------------------------------------------------------------ */
  /* ACTIVE SLOTS                                                             */
  /* ------------------------------------------------------------------------ */

  const activeSlots = useMemo(() => {
    if (!selectedDate) return [];
    const dateKey = toLocalISODate(selectedDate);
    const configuredSlots = availabilityOverrides[dateKey];
    const isToday = toLocalISODate(selectedDate) === toLocalISODate(currentTime);
    const slots =
      configuredSlots ??
      (isToday && trial === "offline"
        ? (selectedLocation?.offlineSlots ?? ["10:00", "18:00"])
        : getDefaultTrialSlots(trial, dateKey));

    if (!isToday) return slots;

    return slots.filter((slot) => {
      const [hours, minutes] = slot.split(":").map(Number);
      const slotDate = new Date(selectedDate);
      slotDate.setHours(hours, minutes, 0, 0);
      return currentTime.getTime() <= slotDate.getTime() + 60 * 60 * 1000;
    });
  }, [trial, selectedDate, selectedLocation, availabilityOverrides, currentTime]);

  useEffect(() => {
    const interval = window.setInterval(() => setCurrentTime(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const activeDaysClosed = useMemo(() => {
    if (trial === "online") {
      return ONLINE_CONFIG.daysClosed;
    }

    return selectedLocation?.offlineDaysClosed ?? [];
  }, [trial, selectedLocation]);

  useEffect(() => {
    setVisibleMonth(calendarMinBookableDate);
  }, [calendarMinBookableDate]);

  /* ------------------------------------------------------------------------ */
  /* MODE LABEL                                                               */
  /* ------------------------------------------------------------------------ */

  const modeLabel = trial === "offline" ? "Offline" : "Online";

  const locationLabel =
    trial === "offline"
      ? (selectedLocation?.shortName ?? "Nearest center")
      : "Online trial";

  /* ------------------------------------------------------------------------ */
  /* FULL RESET                                                               */
  /* ------------------------------------------------------------------------ */

  const resetDialogState = () => {
    locationRequestIdRef.current += 1;
    locationSearchAbortRef.current?.abort();

    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }

    setStep(1);

    setForm(initialForm);

    setSelectedDate(undefined);
    setSelectedTime(null);
    setIsManualSchedule(false);
    setRequestedTrialDate("");
    setRequestedTrialTime("");

    setTrial("online");
    setLocationId(null);

    setDetectedLocation(null);
    setLocationLoading(false);
    setLocationVerified(false);
    setLocationMessage("");
    setLocationSuggestions([]);
    setLocationSuggestionsOpen(false);

    setPreferredCenter(null);
    setPreferredCenterError("");

    setLeadId(null);
    setManageBookingOpen(false);
    setManageEmail("");
    setManageCode("");
    setManageCodeSent(false);
    setManageError(false);
    setManageToken(null);
    setManagedBookings([]);
    setSelectedManagedBooking(null);
    setManageMessage("");
    setManageBusy(false);
    setSavingLead(false);
    setSubmitting(false);

    setFieldErrors({});
    setNotice(null);
  };

  /* ------------------------------------------------------------------------ */
  /* RESET ONLY SCHEDULE / STEP                                               */
  /* ------------------------------------------------------------------------ */

  const clearSelectedSchedule = () => {
    setSelectedDate(undefined);
    setSelectedTime(null);
    setIsManualSchedule(false);
    setRequestedTrialDate("");
    setRequestedTrialTime("");
    setNotice(null);
  };

  const resetScheduleState = () => {
    setStep(1);
    clearSelectedSchedule();
    setFieldErrors({});
    setManageBookingOpen(false);
    setManageEmail("");
    setManageCode("");
    setManageCodeSent(false);
    setManageError(false);
    setManageToken(null);
    setManagedBookings([]);
    setSelectedManagedBooking(null);
    setManageMessage("");
  };

  /* ------------------------------------------------------------------------ */
  /* DATE DISABLED                                                             */
  /* ------------------------------------------------------------------------ */

  const isDateDisabledForMode = (date: Date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      return true;
    }

    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);

    const earliestBookableDate = new Date();
    earliestBookableDate.setHours(0, 0, 0, 0);
    const isToday = normalized.getTime() === earliestBookableDate.getTime();

    if (normalized < earliestBookableDate) {
      return true;
    }

    const dateKey = toLocalISODate(normalized);
    const dayOfWeek = normalized.getDay();
    if (trial === "online" && (dayOfWeek === 0 || dayOfWeek === 6)) {
      return true;
    }

    const configuredSlots = availabilityOverrides[dateKey];
    if (configuredSlots !== undefined) {
      return configuredSlots.length === 0;
    }

    if (
      trial === "offline" &&
      !isToday &&
      dayOfWeek !== 0 &&
      dayOfWeek !== 6
    ) {
      return true;
    }

    return activeDaysClosed.includes(dayOfWeek);
  };

  useEffect(() => {
    const year = visibleMonth.getFullYear();
    const month = visibleMonth.getMonth();
    const from = toLocalISODate(new Date(year, month, 1));
    const to = toLocalISODate(new Date(year, month + 1, 0));
    let active = true;
    setAvailabilityLoading(true);
    setAvailabilityError("");

    fetch(`/api/free-trial/availability?mode=${trial}&from=${from}&to=${to}`)
      .then(async (response) => {
        const result = (await response.json()) as {
          success: boolean;
          availability?: TrialAvailabilityOverrides;
          message?: string;
        };
        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load trial availability.",
          );
        }
        if (active) setAvailabilityOverrides(result.availability ?? {});
      })
      .catch((availabilityError: unknown) => {
        console.error("Unable to load trial availability:", availabilityError);
        if (active) {
          setAvailabilityOverrides({});
          setAvailabilityError(
            availabilityError instanceof Error
              ? availabilityError.message
              : "Unable to load trial availability.",
          );
        }
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [trial, visibleMonth]);

  useEffect(() => {
    if (!selectedDate) return;

    if (isDateDisabledForMode(selectedDate)) {
      clearSelectedSchedule();
    }
  }, [selectedDate, trial, locationId, selectedLocation]);

  useEffect(() => {
    if (selectedTime && !activeSlots.includes(selectedTime)) {
      setSelectedTime(null);
    }
  }, [selectedTime, activeSlots]);

  /* ------------------------------------------------------------------------ */
  /* AUTO OPEN                                                                */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    if (openRequest > 0) {
      resetScheduleState();
      setOpen(true);
    }
  }, [openRequest]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("calendar");
    if (!status) return;
    params.delete("calendar");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    setOpen(false);
    if (status === "connected") {
      setSuccessTitle("Google Calendar connected");
      setSuccessMessage("Your trial is in your Google Calendar. Calendar reminders are set for 1 hour and 15 minutes before.");
    } else {
      setSuccessTitle(status === "cancelled" ? "Calendar connection cancelled" : "Calendar connection failed");
      setSuccessMessage(status === "cancelled" ? "Your booking is unchanged. You can connect Google Calendar any time." : "We couldn't connect Google Calendar. Your booking is unchanged; please try again.");
    }
    setSuccessOpen(true);
  }, []);

  useEffect(() => {
    if (open && !hasTrackedPopupOpenRef.current) {
      hasTrackedPopupOpenRef.current = true;
      trackFreeTrialPopupOpened();
      track("free_trial_form_started");
    } else if (!open) {
      hasTrackedPopupOpenRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    const handleOpenTrialForm = () => {
      resetScheduleState();
      setOpen(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    window.addEventListener("cyborg:open-trial-form", handleOpenTrialForm);
    return () => {
      window.removeEventListener("cyborg:open-trial-form", handleOpenTrialForm);
    };
  }, []);

  /* ------------------------------------------------------------------------ */
  /* HERO OBSERVER                                                            */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    const node = sectionRef.current;

    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShowTrialOverlayText(true);
        }
        setIsHeroVisible(entry.isIntersecting);
      },
      { threshold: 0.3 },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  /* ------------------------------------------------------------------------ */
  /* UPDATE FIELD                                                             */
  /* ------------------------------------------------------------------------ */

  const updateField = (field: keyof typeof initialForm, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setNotice(null);

    setFieldErrors((current) => ({
      ...current,
      [field]: undefined,
    }));
  };

  const updateDateOfBirth = (value: string) => {
    const age = calculateAge(value);

    setForm((current) => ({
      ...current,
      dateOfBirth: value,
      age: age === null ? "" : String(age),
    }));
    setNotice(null);
    setFieldErrors((current) => ({
      ...current,
      dateOfBirth: undefined,
    }));
  };

  /* ------------------------------------------------------------------------ */
  /* GEOCODE                                                                  */
  /* ------------------------------------------------------------------------ */

  const searchLocationSuggestions = async (address: string) => {
    const requestId = ++locationRequestIdRef.current;
    locationSearchAbortRef.current?.abort();
    const controller = new AbortController();
    locationSearchAbortRef.current = controller;

    const trimmed = address.trim();

    if (!trimmed) {
      setDetectedLocation(null);
      setLocationVerified(false);
      setLocationMessage("");
      setLocationSuggestions([]);
      setLocationId(null);
      setTrial("online");
      setLocationLoading(false);
      return;
    }

    setLocationLoading(true);
    setLocationVerified(false);
    setLocationId(null);
    setTrial("online");
    setLocationMessage("Finding your location...");

    try {
      const url =
        "https://nominatim.openstreetmap.org/search" +
        "?format=json" +
        "&limit=3" +
        `&q=${encodeURIComponent(trimmed)}`;

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Unable to find location.");
      }

      const results = await response.json();

      if (requestId !== locationRequestIdRef.current) return;

      if (!Array.isArray(results) || results.length === 0) {
        setLocationSuggestions([]);
        setLocationSuggestionsOpen(false);
        setLocationMessage("No matching locations. Try a nearby area or city.");
        return;
      }

      const suggestions = results
        .map(
          (result: {
            lat: string;
            lon: string;
            display_name: string;
            place_id: number;
          }) => ({
            id: String(result.place_id),
            lat: Number(result.lat),
            lng: Number(result.lon),
            displayName: result.display_name,
          }),
        )
        .filter(
          (result: LocationSuggestion) =>
            Number.isFinite(result.lat) && Number.isFinite(result.lng),
        );

      setLocationSuggestions(suggestions);
      setLocationSuggestionsOpen(suggestions.length > 0);
      setLocationMessage(
        suggestions.length
          ? "Select your location from the suggestions."
          : "No matching locations. Try a nearby area or city.",
      );
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        return;
      }

      if (requestId !== locationRequestIdRef.current) return;

      console.error("Geocoding error:", error);

      setDetectedLocation(null);
      setLocationVerified(false);
      setLocationSuggestions([]);
      setLocationSuggestionsOpen(false);
      setTrial("online");
      setLocationId(null);

      setLocationMessage(
        "Could not verify this location. Please enter a valid location.",
      );
    } finally {
      if (requestId === locationRequestIdRef.current) {
        setLocationLoading(false);
      }
    }
  };

  const selectLocationSuggestion = (suggestion: LocationSuggestion) => {
    locationRequestIdRef.current += 1;
    locationSearchAbortRef.current?.abort();
    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
      locationDebounceRef.current = null;
    }

    setForm((current) => ({ ...current, location: suggestion.displayName }));
    setDetectedLocation(suggestion);
    setLocationSuggestions([]);
    setLocationSuggestionsOpen(false);
    setLocationLoading(false);
    setLocationVerified(true);
    setFieldErrors((current) => ({ ...current, location: undefined }));
    setNotice(null);
    clearSelectedSchedule();

    const nearest = findNearestLocation(
      suggestion.lat,
      suggestion.lng,
      LOCATIONS,
    );
    if (nearest && nearest.distanceKm <= MAX_OFFLINE_DISTANCE_KM) {
      setTrial("offline");
      setLocationId(nearest.location.id);
      setLocationMessage(
        "Trial class will be conducted at our headquarters in Kalyani Nagar, Pune.",
      );
    } else {
      setTrial("online");
      setLocationId(null);
      setLocationMessage("Trial class will be conducted online.");
    }
  };

  /* ------------------------------------------------------------------------ */
  /* LOCATION INPUT                                                           */
  /* ------------------------------------------------------------------------ */

  const handleLocationChange = (value: string) => {
    locationRequestIdRef.current += 1;
    locationSearchAbortRef.current?.abort();
    updateField("location", value);

    setDetectedLocation(null);
    setLocationVerified(false);
    setLocationMessage("");
    setLocationSuggestions([]);
    setLocationSuggestionsOpen(false);

    clearSelectedSchedule();
    setTrial("online");
    setLocationId(null);

    if (locationDebounceRef.current) {
      clearTimeout(locationDebounceRef.current);
    }

    if (value.trim().length < 3) {
      setLocationLoading(false);
      return;
    }

    setLocationLoading(true);

    locationDebounceRef.current = setTimeout(() => {
      searchLocationSuggestions(value);
    }, 400);
  };

  /* ------------------------------------------------------------------------ */
  /* CONTINUE-CENTER CHECKBOX                                                */
  /* ------------------------------------------------------------------------ */

  const handlePreferredCenterToggle = (id: string) => {
    // Single-select behaviour via checkboxes: picking one clears the rest.
    setPreferredCenter((current) => (current === id ? null : id));
    setPreferredCenterError("");
    setNotice(null);
  };

  /* ------------------------------------------------------------------------ */
  /* VALIDATE STEP 1                                                         */
  /* ------------------------------------------------------------------------ */

  const validateStepOne = () => {
    const errors: Partial<Record<keyof typeof initialForm, string>> = {};

    const studentName = form.studentName.trim();
    const dateOfBirth = form.dateOfBirth.trim();
    const contactNumber = form.contactNumber.trim();
    const email = form.email.trim();
    const programInterest = form.programInterest.trim();
    const referralSource = form.referralSource.trim();
    const location = form.location.trim();

    if (!studentName) {
      errors.studentName = "Child’s name is required.";
    }

    const age = calculateAge(dateOfBirth);
    if (age === null || age < 4 || age > 18) {
      errors.dateOfBirth = "Select a valid date of birth for ages 4–18.";
    }

    if (!/^\d{10}$/.test(contactNumber)) {
      errors.contactNumber = "Enter a valid 10 digit mobile number.";
    }

    if (!EMAIL_REGEX.test(email)) {
      errors.email = "Enter a valid email address.";
    }

    if (!PROGRAM_INTEREST_OPTIONS.some((option) => option === programInterest)) {
      errors.programInterest = "Please select a program of interest.";
    }

    if (!referralSource) {
      errors.referralSource = "Please select how you heard about us.";
    }

    if (!location) {
      errors.location = "Please enter your location.";
    }

    if (location && !locationVerified) {
      errors.location = "Please wait for your location to be verified.";
    }

    if (trial === "offline" && !selectedLocation) {
      errors.location =
        "Nearest offline center could not be determined. Please verify your location again.";
    }

    setFieldErrors(errors);

    let preferredCenterOk = true;

    if (trial === "offline") {
      if (!preferredCenter) {
        setPreferredCenterError("Please select an option.");
        preferredCenterOk = false;
      } else {
        setPreferredCenterError("");
      }
    } else {
      setPreferredCenterError("");
    }

    return Object.keys(errors).length === 0 && preferredCenterOk;
  };

  /* ------------------------------------------------------------------------ */
  /* BUILD PAYLOAD (shared by both save paths)                               */
  /* ------------------------------------------------------------------------ */

  const buildPayload = (options: {
    status: "incomplete" | "booked";
    trialDate: string | null;
    trialTime: string | null;
    requestedTrialDate?: string;
    requestedTrialTime?: string;
  }) => ({
    studentName: form.studentName.trim(),
    age: Number(form.age),
    contactNumber: form.contactNumber.trim(),
    email: form.email.trim().toLowerCase(),
    programInterest: form.programInterest,
    referralSource: form.referralSource,

    location: form.location.trim(),

    latitude: detectedLocation?.lat ?? null,
    longitude: detectedLocation?.lng ?? null,

    trialMode: trial,

    locationId: trial === "offline" ? (selectedLocation?.id ?? null) : null,

    locationName:
      trial === "offline" ? (selectedLocation?.shortName ?? null) : "Online",

    // Chosen trial visit option. Stored as-is and used to decide whether the
    // student should proceed to time-slot selection.
    preferredCenter,

    trialDate: options.trialDate,
    trialTime: options.trialTime,
    ...(options.requestedTrialDate && options.requestedTrialTime
      ? {
          requestedTrialDate: options.requestedTrialDate,
          requestedTrialTime: options.requestedTrialTime,
        }
      : {}),

    status: options.status,

    nextFollowUpDate: null,
    assignedTo: null,
    remark: "",

    source: "website",
    createdFrom: "free-trial-page",
  });

  const requestManageCode = async () => {
    setManageBusy(true);
    setManageMessage("");
    setManageError(false);
    try {
      const response = await fetch("/api/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request-code", email: manageEmail }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(data.message || "Unable to send a code.");
      setManageCodeSent(true);
      setManageMessage(data.message || "Check your email for a verification code.");
    } catch (error) {
      setManageError(true);
      setManageMessage(error instanceof Error ? error.message : "Unable to send a code.");
    } finally {
      setManageBusy(false);
    }
  };

  const verifyManageCode = async () => {
    setManageBusy(true);
    setManageMessage("");
    setManageError(false);
    try {
      const response = await fetch("/api/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-code",
          email: manageEmail,
          code: manageCode,
        }),
      });
      const data = (await response.json()) as {
        message?: string;
        token?: string;
        bookings?: ManagedTrialBooking[];
      };
      if (!response.ok || !data.token || !data.bookings?.length) {
        throw new Error(data.message || "Unable to verify this booking.");
      }
      const booking = data.bookings[0];
      setManageToken(data.token);
      setManagedBookings(data.bookings);
      setSelectedManagedBooking(booking);
      setTrial(booking.trialMode);
      setLocationId(getPickerLocationId(booking.trialMode, booking.locationId));
      setLocationVerified(true);
      setSelectedDate(undefined);
      setSelectedTime(null);
      setIsManualSchedule(false);
      setStep(2);
    } catch (error) {
      setManageError(true);
      setManageMessage(error instanceof Error ? error.message : "Unable to verify this booking.");
    } finally {
      setManageBusy(false);
    }
  };

  const chooseManagedBooking = (bookingId: string) => {
    const booking = managedBookings.find((item) => item.id === bookingId);
    if (!booking) return;
    setSelectedManagedBooking(booking);
    setTrial(booking.trialMode);
    setLocationId(getPickerLocationId(booking.trialMode, booking.locationId));
    setSelectedDate(undefined);
    setSelectedTime(null);
  };

  const connectGoogleCalendar = async (calendarConnectToken?: string) => {
    const registrationId = calendarConnectToken ? calendarBooking?.id : selectedManagedBooking?.id;
    if (!registrationId || (!calendarConnectToken && !manageToken)) return;
    setCalendarConnecting(true);
    setCalendarConnectMessage("");
    setManageMessage("");
    try {
      const response = await fetch("/api/free-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect-google-calendar",
          registrationId,
          ...(calendarConnectToken ? { calendarConnectToken } : { managementToken: manageToken }),
        }),
      });
      const result = (await response.json()) as { success?: boolean; authorizationUrl?: string; message?: string };
      if (!response.ok || !result.success || !result.authorizationUrl) {
        throw new Error(result.message || "Unable to start Google Calendar connection.");
      }
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      setManageError(true);
      setManageMessage(error instanceof Error ? error.message : "Unable to start Google Calendar connection.");
      setCalendarConnectMessage(error instanceof Error ? error.message : "Unable to start Google Calendar connection.");
      setCalendarConnecting(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* SAVE LEAD -> GO TO SLOTS (or finalize directly)                          */
  /* ------------------------------------------------------------------------ */

  const handleNextFromStep1 = async () => {
    if (!validateStepOne()) return;

    if (locationLoading) {
      setNotice({
        type: "error",
        message: "Please wait while we verify your location.",
      });
      return;
    }

    if (!locationVerified) {
      setNotice({
        type: "error",
        message: "Please wait for your location to be verified.",
      });
      return;
    }

    if (trial === "offline" && !selectedLocation) {
      setNotice({
        type: "error",
        message: "Offline center could not be determined.",
      });
      return;
    }

    // Everyone — offline (either HQ preference) or online — proceeds to
    // step 2 to pick a date/time slot.
    const skipTimeSlot =
      trial === "offline" && preferredCenter === "unable-to-visit-hq";

    setSavingLead(true);
    setNotice(null);

    const payload = buildPayload(
      skipTimeSlot
        ? { status: "booked", trialDate: null, trialTime: null }
        : { status: "incomplete", trialDate: null, trialTime: null },
    );

    console.log("STEP 1 PAYLOAD:", payload);

    try {
      const response = await fetch(
        leadId ? `/api/free-trial/${leadId}` : "/api/free-trial",
        {
          method: leadId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not save your details.");
      }

      track("free_trial_details_submitted", { mode: trial });

      if (!leadId) trackMetaLead();

      if (data.id) {
        setLeadId(data.id);
      }

      const serverMode: TrialMode =
        data.trialMode === "offline" || data.trialMode === "online"
          ? data.trialMode
          : trial;

      if (serverMode === "offline") {
        const serverLocationId =
          typeof data.locationId === "string" ? data.locationId : locationId;

        const validServerLocation = LOCATIONS.some(
          (location) => location.id === serverLocationId,
        );

        setTrial("offline");

        if (validServerLocation) {
          setLocationId(serverLocationId);
        }
      } else {
        setTrial("online");
        setLocationId(null);
      }

      if (skipTimeSlot) {
        // No time slot for non-Kalyani-Nagar preference — done here.
        setStep(1);
        setForm(initialForm);
        setSelectedDate(undefined);
        setSelectedTime(null);
        setLeadId(null);

        setTrial("online");
        setLocationId(null);

        setDetectedLocation(null);
        setLocationMessage("");
        setLocationVerified(false);

        setPreferredCenter(null);
        setPreferredCenterError("");

        setFieldErrors({});
        setNotice(null);

        setOpen(false);
        setSuccessTitle("Thank You !!");
        setSuccessMessage(
          "We understand that visiting our Kalyani Nagar HQ may not be convenient.\n\nOur counsellor will connect with you shortly to understand your preference and suggest the best available trial option for your child.\n\n📞 Please keep your phone available for a call from our official number 9175159292.",
        );
        setSuccessOpen(true);
      } else {
        setSelectedDate(undefined);
        setSelectedTime(null);
        setStep(2);
        setNotice(null);
      }
    } catch (error) {
      console.error("Lead save error:", error);

      setNotice({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to save your details.",
      });
    } finally {
      setSavingLead(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* BACK                                                                     */
  /* ------------------------------------------------------------------------ */

  const handleBack = () => {
    setNotice(null);

    if (step === 2) {
      setSelectedDate(undefined);
      setSelectedTime(null);
      setStep(1);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* FINAL SUBMIT                                                             */
  /* ------------------------------------------------------------------------ */

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isManualSchedule && (!requestedTrialDate || !requestedTrialTime)) {
      setNotice({
        type: "error",
        message: "Please enter both a preferred trial date and time.",
      });
      return;
    }

    if (!isManualSchedule && !selectedDate) {
      setNotice({
        type: "error",
        message: "Please select a trial date.",
      });
      return;
    }

    if (!isManualSchedule && !selectedTime) {
      setNotice({
        type: "error",
        message: "Please select a trial time.",
      });
      return;
    }

    if (!locationVerified) {
      setStep(1);
      setNotice({
        type: "error",
        message: "Location verification is required.",
      });
      return;
    }

    if (trial === "offline" && !selectedLocation) {
      setStep(1);
      setNotice({
        type: "error",
        message: "Offline center could not be determined.",
      });
      return;
    }

    const trialDate = selectedDate ? toLocalISODate(selectedDate) : null;

    if (!isManualSchedule && !trialDate) {
      setNotice({
        type: "error",
        message: "Please select a valid trial date.",
      });
      return;
    }

    setSubmitting(true);
    setNotice(null);

    if (manageToken && selectedManagedBooking && trialDate && selectedTime) {
      try {
        const response = await fetch("/api/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reschedule",
            token: manageToken,
            registrationId: selectedManagedBooking.id,
            trialDate,
            trialTime: selectedTime,
          }),
        });
        const data = (await response.json()) as { success?: boolean; message?: string };
        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to reschedule this trial.");
        }
        setOpen(false);
        setSuccessTitle("Trial Rescheduled");
        const displayDate = new Date(`${trialDate}T00:00:00`).toLocaleDateString(
          "en-IN",
          { day: "numeric", month: "long", year: "numeric" },
        );
        setSuccessMessage(
          `The trial for ${selectedManagedBooking.studentName} has been moved to ${displayDate} at ${selectedTime}. A confirmation email has been sent.`,
        );
        setSuccessOpen(true);
        setManageToken(null);
        setManagedBookings([]);
        setSelectedManagedBooking(null);
      } catch (error) {
        setNotice({
          type: "error",
          message: error instanceof Error ? error.message : "Unable to reschedule this trial.",
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const payload = isManualSchedule
      ? buildPayload({
          status: "incomplete",
          trialDate: null,
          trialTime: null,
          requestedTrialDate,
          requestedTrialTime,
        })
      : buildPayload({
          status: "booked",
          trialDate,
          trialTime: selectedTime,
        });

    console.log("FINAL BOOKING PAYLOAD:", payload);

    try {
      const response = await fetch(
        leadId ? `/api/free-trial/${leadId}` : "/api/free-trial",
        {
          method: leadId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Registration failed.");
      }

      const bookingConfirmed = payload.status === "booked";
      if (bookingConfirmed) {
        track("free_trial_booking_completed", { mode: trial });
      }

      if (!leadId) trackMetaLead();
      const confirmationMessage = bookingConfirmed
        ? `Your free trial is booked for ${selectedDate!.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })} at ${selectedTime}. We look forward to seeing you!`
        : "YOUR RESPONSE IS RECORDED. Our team will contact you shortly to help arrange the best available trial option for your child. Please keep your phone available for a call from our official number 9175159292.";

      setCalendarBooking(bookingConfirmed && typeof data.id === "string" &&
        typeof data.calendarConnectToken === "string"
        ? { id: data.id, token: data.calendarConnectToken }
        : null);

      setStep(1);
      setForm(initialForm);
      setSelectedDate(undefined);
      setSelectedTime(null);
      setIsManualSchedule(false);
      setRequestedTrialDate("");
      setRequestedTrialTime("");
      setLeadId(null);

      setTrial("online");
      setLocationId(null);

      setDetectedLocation(null);
      setLocationMessage("");
      setLocationVerified(false);

      setPreferredCenter(null);
      setPreferredCenterError("");

      setFieldErrors({});
      setNotice(null);

      setOpen(false);
      setSuccessTitle(bookingConfirmed ? "Booking Confirmed!" : "Thank You !!");
      setSuccessMessage(confirmationMessage);
      setSuccessOpen(true);
    } catch (error) {
      console.error("Registration error:", error);

      setNotice({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to save registration.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* RENDER                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <section
      id="home"
      ref={sectionRef}
      className="relative w-full overflow-hidden bg-gradient-to-r from-red-300/40 via-white to-red-50/40 px-6 py-8 font-sans md:pt-20 lg:flex lg:min-h-screen lg:items-center"
    >
      {/* ------------------------------------------------------------------ */}
      {/* HERO OVERLAY                                                        */}
      {/* ------------------------------------------------------------------ */}

      <div
        aria-hidden={!showTrialOverlayText}
        className={`pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 transition-all duration-700 ${
          showTrialOverlayText
            ? "translate-y-0 opacity-100"
            : "-translate-y-2 opacity-0"
        }`}
      >
        <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-white/90 px-4 py-1.5 text-xs font-semibold shadow-md backdrop-blur-sm md:text-sm">
          <Sparkles size={14} className="text-red-600" />
          See what your child will do in a trial class
        </span>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* BACKGROUND                                                          */}
      {/* ------------------------------------------------------------------ */}

      <div className="pointer-events-none absolute inset-0 opacity-10">
        <svg
          className="h-full w-full"
          viewBox="0 0 1440 800"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <g stroke="#3D3D3D" strokeWidth="1">
            <path d="M0 120 H180 L220 160 H420" />
            <path d="M1440 90 H1240 L1200 130 H1000 L960 90" />
            <path d="M0 620 H140 L180 660 H360 L400 700" />
            <path d="M1440 700 H1260 L1220 660 H1040" />
            <path d="M700 0 V80 L740 120 V260" />
            <path d="M760 800 V680 L720 640 V520" />
          </g>

          <g fill="#ED1C24">
            <circle cx="420" cy="160" r="4" />
            <circle cx="960" cy="90" r="4" />
            <circle cx="400" cy="700" r="4" />
            <circle cx="1040" cy="660" r="4" />
            <circle cx="740" cy="260" r="4" />
            <circle cx="720" cy="520" r="4" />
          </g>
        </svg>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* HERO CONTENT                                                        */}
      {/* ------------------------------------------------------------------ */}

      <div className="relative z-10 mx-auto md:py-4 py-20 grid w-full max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-white px-5 py-1.5 text-xs font-bold uppercase tracking-wide md:text-sm">
            <span>Robotics</span>
            <span className="h-1 w-1 rounded-full bg-red-600" />
            <span>Coding</span>
            <span className="h-1 w-1 rounded-full bg-red-600" />
            <span>STEM | ages 5-25</span>
          </div>
          <div className="flex min-w-0 flex-col">
            <h1 className="text-balance text-[clamp(2rem,4.2vw,3.5rem)] font-black uppercase leading-[1.05] tracking-tight text-neutral-950 motion-safe:animate-fadeUp">
              Where Curiosity{" "}
              <span className="relative inline-block whitespace-nowrap">
                <span className="bg-gradient-to-r from-red-600 to-red-800 bg-clip-text text-transparent">
                  Becomes Creation
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 200 12"
                  preserveAspectRatio="none"
                  className="absolute -bottom-1.5 left-0 h-2 w-full text-red-800"
                >
                  <path
                    d="M2 8 Q 50 1, 100 6 T 198 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p
              className="mt-5 mb-2 max-w-md text-pretty text-base leading-relaxed text-neutral-700 motion-safe:animate-fadeUp lg:text-lg"
              style={{ animationDelay: "120ms" }}
            >
              Hands-on robotics and coding programs designed to help children{" "}
              <strong className="font-semibold text-neutral-950">
                build, experiment, solve problems
              </strong>{" "}
              and create, online and offline.
            </p>
          </div>
          <p
            className="mt-2 mb-6 max-w-md text-pretty text-base leading-relaxed text-neutral-700 motion-safe:animate-fadeUp lg:text-lg"
            style={{ animationDelay: "120ms" }}
          >
            <strong className="font-semibold text-neutral-950">
              {" "}
              Robotics | Coding | Electronics | 3D Printing | Python | Drones |
              AWS{" "}
            </strong>{" "}
            | + More —{" "}
            <strong className="font-semibold bg-gradient-to-r from-red-600 to-red-800 bg-clip-text text-transparent">
              {" "}
              Everything under one roof.{" "}
            </strong>{" "}
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Primary CTA */}
            <button
              type="button"
              className="group inline-flex h-[52px] items-center justify-center gap-2.5 rounded-lg bg-red-700  px-7 text-base font-bold text-white shadow-[0_8px_24px_-6px_#ED1C24] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-6px_#ED1C24] lg:text-md"
              onClick={() => {
                resetScheduleState();
                setOpen(true);
              }}
            >
              <CalendarIcon size={18} />

              <span>Book a FREE Trial</span>

              <ArrowRight
                size={18}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </button>

            {/* Secondary CTA */}
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById("journey")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group inline-flex h-[52px] items-center justify-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-7 text-base font-bold text-gray-900 transition-all duration-300 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50 hover:text-red-700 lg:text-md"
            >
              <span>See the Cyborg Journey</span>

              <ArrowRight
                size={18}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-500 lg:text-sm">
            <Lock size={13} className="text-red-600" />
            <span>
              45-minute experience . Child assessment . Parent counselling . No
              prior robotics experience required
            </span>
          </div>
        </div>
        <div className="group relative mx-auto aspect-[9/16] max-h-[500px] w-full max-w-[20rem] overflow-hidden rounded-3xl border border-red-100 bg-black shadow-2xl">
          {/* background video */}
          <video
            ref={reelVideoRef}
            src="https://res.cloudinary.com/dqiarwxml/video/upload/v1789994845/a_01007515905417569596144750_2_896025210_hiqll3.mp4"
            poster="/images/cyborg-hero-poster.jpg"
            className="absolute inset-0 h-full w-full cursor-pointer object-cover"
            playsInline
            loop
            preload="none"
            onClick={toggleReelPlayback}
            onLoadedMetadata={(e) => setReelDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => updateReelPosition(e.currentTarget)}
          />

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/50" />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full ">
                <Image
                  width={40}
                  height={40}
                  src="/cyborglogo.png"
                  alt="Cyborg Robotics"
                  className="h-full w-full object-cover"
                />
              </span>
              <span className="text-sm font-semibold text-white">
                Cyborg Robotics
              </span>
            </div>
            <span className="text-sm font-medium text-white/90 bg-red-800 p-1 rounded-xl">
              <span ref={reelTimeRemainingRef}>
                {formatTime(reelDuration - reelCurrentTimeRef.current)}
              </span>
            </span>
          </div>

          <button
            type="button"
            aria-label={isReelPlaying ? "Pause video" : "Play video"}
            onClick={toggleReelPlayback}
            className={`absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-black/30 backdrop-blur-sm transition-opacity duration-200 ${
              isReelPlaying
                ? "opacity-0 group-hover:opacity-100"
                : "opacity-100"
            }`}
          >
            {isReelPlaying ? (
              <Pause className="h-6 w-6 fill-white text-white" />
            ) : (
              <Play className="h-6 w-6 fill-white text-white" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleReelMute}
            aria-label={isReelMuted ? "Turn video sound on" : "Mute video"}
            className="absolute right-3 top-14 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
          >
            {isReelMuted ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </button>

          {/* right side action icons */}
          <div className="absolute right-3 bottom-16 flex flex-col items-center gap-4">
            <div className="flex flex-col items-center gap-1">
              <Heart className="h-6 w-6 fill-red-600 text-red-600" />
              <span className="text-xs font-semibold text-white">1,250</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <MessageCircle className="h-6 w-6 fill-white text-white" />
              <span className="text-xs font-semibold text-white">24</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Send className="h-6 w-6  text-white" />
              <span className="text-xs font-semibold text-white">96</span>
            </div>
            <MoreHorizontal className="h-5 w-5 text-white" />
          </div>

          {/* caption */}
          <div className="absolute bottom-10 left-4 max-w-[75%]">
            <p className="text-2xl font-extrabold uppercase leading-tight text-white">
              IMAGINE. <span className="text-red-500">BUILD.</span>{" "}
              <span className="text-red-500">INNOVATE.</span> REPEAT.
            </p>
          </div>

          {/* progress bar */}
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 px-3 pb-2">
            <button
              type="button"
              onClick={toggleReelPlayback}
              aria-label={isReelPlaying ? "Pause" : "Play"}
            >
              {isReelPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-white text-white" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-white text-white" />
              )}
            </button>

            <div
              onClick={handleReelSeek}
              className="group/bar relative h-[3px] flex-1 cursor-pointer rounded-full bg-white/30 py-2 [background-clip:content-box]"
            >
              <div className="pointer-events-none absolute inset-y-0 my-auto h-[3px] w-full rounded-full bg-white/30" />
              <div
                ref={reelProgressRef}
                className="pointer-events-none absolute inset-y-0 my-auto h-[3px] rounded-full bg-red-600"
                style={{ width: "0%" }}
              />
              <div
                ref={reelProgressThumbRef}
                className="pointer-events-none absolute top-1/2 h-[10px] w-[10px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 shadow transition-opacity opacity-0 group-hover/bar:opacity-100"
                style={{ left: "0%" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* TRIAL DIALOG                                                        */}
      {/* ------------------------------------------------------------------ */}

      <Modal
        isOpen={open}
        onClose={() => {
          setOpen(false);
          resetScheduleState();
        }}
        showHeader={false}
        className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-2xl rounded-2xl border-none bg-white p-0 sm:max-h-[94dvh] sm:w-[calc(100vw-2rem)]"
      >
        {/* ================================================================ */}
        {/* MODERN HEADER                                                     */}
        {/* ================================================================ */}

        <div className="relative overflow-hidden bg-gradient-to-br from-[#7f1114] via-[#a81b1e] to-[#e4572e] p-4 pr-12 text-left text-white sm:p-6 sm:pr-14">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              resetScheduleState();
            }}
            aria-label="Close trial registration"
            className="absolute right-4 top-4 z-10 grid size-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="size-5" />
          </button>
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-red-300/10 blur-3xl" />

          <div className="relative">
            <span className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide backdrop-blur-sm">
              <CalendarCheck className="h-3.5 w-3.5" />
              Takes under 2 minutes
            </span>

            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {step === 1 && "Trial Registration"}
              {step === 2 &&
                (manageToken ? "Manage your trial" : "Pick your slot")}
            </h2>

            <p className="mt-1.5 text-sm leading-relaxed text-white/75">
              {step === 1 &&
                "Step 1 of 2 — Enter your student and location details."}

              {step === 2 &&
                (manageToken
                  ? `Choose a new ${modeLabel.toLowerCase()} trial date and time.`
                  : `Step 2 of 2 — choose a ${modeLabel.toLowerCase()} trial date and time.`)}
            </p>

            {/* ============================================================ */}
            {/* MODERN STEPPER                                                 */}
            {/* ============================================================ */}

            <div className="mt-6 flex items-center">
              <div className="flex min-w-0 items-center">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-all duration-300 ${
                    step >= 1
                      ? "border-white bg-white text-[#a81b1e] shadow-lg shadow-black/10"
                      : "border-white/40 bg-white/10 text-white/60"
                  }`}
                >
                  {step > 1 ? <CheckCircle2 className="h-5 w-5" /> : "1"}
                </div>

                <div className="ml-2.5 hidden sm:block">
                  <p
                    className={`text-[11px] font-bold tracking-wider transition-colors ${
                      step >= 1 ? "text-white" : "text-white/50"
                    }`}
                  >
                    DETAILS
                  </p>

                  <p className="mt-0.5 text-[10px] text-white/55">
                    Student & location
                  </p>
                </div>
              </div>

              <div className="mx-3 h-[2px] flex-1 overflow-hidden rounded-full bg-white/20 sm:mx-5">
                <div
                  className={`h-full rounded-full bg-white transition-all duration-500 ${
                    step >= 2 ? "w-full" : "w-0"
                  }`}
                />
              </div>

              <div className="flex min-w-0 items-center">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-all duration-300 ${
                    step >= 2
                      ? "border-white bg-white text-[#a81b1e] shadow-lg shadow-black/10"
                      : "border-white/40 bg-white/10 text-white/60"
                  }`}
                >
                  2
                </div>

                <div className="ml-2.5 hidden sm:block">
                  <p
                    className={`text-[11px] font-bold tracking-wider transition-colors ${
                      step >= 2 ? "text-white" : "text-white/50"
                    }`}
                  >
                    SCHEDULE
                  </p>

                  <p className="mt-0.5 text-[10px] text-white/55">
                    Date & time
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[10px] font-medium text-white/55 sm:hidden">
              <span>Student & location</span>
              <span>Date & time</span>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* FORM                                                              */}
        {/* ================================================================ */}

        <form
          onSubmit={handleSubmit}
          className="grid gap-5 p-4 sm:gap-6 sm:p-6"
        >
          {/* ============================================================== */}
          {/* STEP 1                                                          */}
          {/* ============================================================== */}

          {step === 1 && (
            <div className="grid gap-5">
              <div className={`relative overflow-hidden rounded-2xl border p-4 transition-colors sm:p-5 ${manageBookingOpen ? "border-red-100 bg-gradient-to-br from-red-50/70 via-white to-orange-50/60" : "border-gray-200 bg-white hover:border-red-200"}`}>
                {!manageBookingOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setManageBookingOpen(true);
                      setManageMessage("");
                      setManageCodeSent(false);
                      setManageError(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-4"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700">
                      <CalendarCheck className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-gray-900">
                        Already booked? Manage your trial
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">
                        View your booking or choose a new date and time
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-red-700" />
                  </button>
                ) : (
                  <div className="mx-auto grid max-w-md gap-4">
                    <div className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-red-100 text-red-800">
                        <ShieldCheck className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-gray-900">Manage an existing trial</p>
                      <p className="mt-1 text-xs text-gray-600">
                        We’ll email a one-time code to the address used for the booking.
                      </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                      <span className="grid size-6 place-items-center rounded-full bg-red-700 text-white">1</span>
                      <span className="text-gray-700">Verify email</span>
                      <span className="h-px flex-1 bg-gray-200" />
                      <span className={`grid size-6 place-items-center rounded-full ${manageCodeSent ? "bg-red-700 text-white" : "bg-gray-200 text-gray-500"}`}>2</span>
                      <span className={manageCodeSent ? "text-gray-700" : "text-gray-400"}>Enter code</span>
                    </div>
                    <label className="grid gap-1 text-sm font-medium text-gray-700">
                      Email address
                      <Input
                        type="email"
                        autoComplete="email"
                        value={manageEmail}
                        onChange={(event) => {
                          setManageEmail(event.target.value);
                          setManageCodeSent(false);
                          setManageCode("");
                          setManageMessage("");
                          setManageError(false);
                        }}
                        disabled={manageBusy || manageCodeSent}
                        className="h-11 rounded-lg border border-gray-200 bg-white focus-visible:ring-red-600"
                        required
                      />
                    </label>
                    {!manageCodeSent && <Button
                      type="button"
                      onClick={requestManageCode}
                      disabled={manageBusy || !EMAIL_REGEX.test(manageEmail)}
                      className="h-11 w-full rounded-xl bg-[#a81b1e] text-white shadow-sm hover:bg-[#8f1518]"
                    >
                      {manageBusy ? "Sending…" : "Email me a code"}
                    </Button>}
                    {manageCodeSent && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                        <p className="font-semibold">Check your inbox</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">
                          Enter the six-digit code sent to {manageEmail.trim()}.
                        </p>
                      </div>
                    )}
                    {manageMessage && manageError && (
                      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                        {manageMessage}
                      </p>
                    )}
                    {manageCodeSent && <div className="grid justify-items-center gap-2">
                      <span>Six-digit code</span>
                      <InputOTP
                        aria-label="Six-digit verification code"
                        pattern="[0-9]*"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={manageCode}
                        onChange={(value) => {
                          setManageCode(value);
                          setManageError(false);
                          setManageMessage("");
                        }}
                        disabled={manageBusy}
                      >
                        <InputOTPGroup className="gap-1.5 sm:gap-2">
                          {Array.from({ length: 6 }, (_, index) => (
                            <InputOTPSlot
                              key={index}
                              index={index}
                              className="size-11 rounded-lg border border-gray-200 bg-white text-lg font-bold shadow-sm sm:size-12"
                            />
                          ))}
                        </InputOTPGroup>
                      </InputOTP>
                    </div>}
                    {manageCodeSent && <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        onClick={verifyManageCode}
                        disabled={manageBusy || manageCode.length !== 6}
                        className="h-11 flex-1 rounded-xl bg-[#a81b1e] text-white hover:bg-[#8f1518]"
                      >
                        {manageBusy ? "Verifying…" : "Verify and view booking"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setManageCodeSent(false);
                          setManageCode("");
                          setManageMessage("");
                          setManageError(false);
                          setManageError(false);
                        }}
                        disabled={manageBusy}
                        className="h-11 rounded-xl border-gray-200 bg-white"
                      >
                        Change email
                      </Button>
                    </div>}
                  </div>
                )}
              </div>

              {!manageBookingOpen && <div className="grid gap-5">
              {/* STUDENT DETAILS */}

              <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:p-5">
                <span className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-red-700">
                    <UserRound className="h-3.5 w-3.5" />
                  </span>
                  Student details
                </span>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Child’s name{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <Input
                      required
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.studentName)}
                      aria-describedby={
                        fieldErrors.studentName
                          ? "student-name-error"
                          : undefined
                      }
                      value={form.studentName}
                      onChange={(event) =>
                        updateField("studentName", event.target.value)
                      }
                      className="h-11 border-gray-200 bg-white focus-visible:ring-red-600"
                      placeholder="e.g., Aarav Patil"
                    />
                    {fieldErrors.studentName && (
                      <span
                        id="student-name-error"
                        aria-live="polite"
                        className="text-xs text-red-600"
                      >
                        {fieldErrors.studentName}
                      </span>
                    )}
                  </label>

                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Date of birth{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <Input
                      required
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                      aria-describedby={
                        fieldErrors.dateOfBirth
                          ? "date-of-birth-error"
                          : undefined
                      }
                      type="date"
                      max={toLocalISODate(new Date())}
                      value={form.dateOfBirth}
                      onChange={(event) =>
                        updateDateOfBirth(event.target.value)
                      }
                      className="h-11 border-gray-200 bg-white focus-visible:ring-red-600"
                    />
                    {form.age ? (
                      <span className="text-xs text-gray-500">
                        Age: {form.age}{" "}
                        {Number(form.age) === 1 ? "year" : "years"}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-500">
                        Age will be calculated automatically.
                      </span>
                    )}
                    {fieldErrors.dateOfBirth && (
                      <span
                        id="date-of-birth-error"
                        aria-live="polite"
                        className="text-xs text-red-600"
                      >
                        {fieldErrors.dateOfBirth}
                      </span>
                    )}
                  </label>
                </div>

                <label className="mt-4 grid gap-1.5 text-sm font-medium text-gray-700">
                  <span>
                    Program of interest{" "}
                    <span aria-hidden="true" className="text-red-600">
                      *
                    </span>
                  </span>
                  <select
                    value={form.programInterest}
                    required
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.programInterest)}
                    aria-describedby={
                      fieldErrors.programInterest
                        ? "program-interest-error"
                        : undefined
                    }
                    onChange={(event) =>
                      updateField("programInterest", event.target.value)
                    }
                    className="h-11 rounded-md border border-gray-200 bg-white px-3 text-sm font-normal text-gray-700 outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <option value="">Choose a program</option>
                    {PROGRAM_INTEREST_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.programInterest && (
                    <span
                      id="program-interest-error"
                      aria-live="polite"
                      className="text-xs font-normal text-red-600"
                    >
                      {fieldErrors.programInterest}
                    </span>
                  )}
                </label>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Contact number{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                      <Input
                        required
                        aria-required="true"
                        aria-invalid={Boolean(fieldErrors.contactNumber)}
                        aria-describedby={
                          fieldErrors.contactNumber
                            ? "contact-number-error"
                            : undefined
                        }
                        inputMode="numeric"
                        maxLength={10}
                        value={form.contactNumber}
                        onChange={(event) =>
                          updateField(
                            "contactNumber",
                            event.target.value.replace(/\D/g, "").slice(0, 10),
                          )
                        }
                        className="h-11 border-gray-200 bg-white pl-9 focus-visible:ring-red-600"
                        placeholder="Parent/guardian’s mobile number"
                      />
                    </div>
                    {fieldErrors.contactNumber && (
                      <span
                        id="contact-number-error"
                        aria-live="polite"
                        className="text-xs text-red-600"
                      >
                        {fieldErrors.contactNumber}
                      </span>
                    )}
                  </label>

                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Email{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                      <Input
                        required
                        aria-required="true"
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={
                          fieldErrors.email ? "email-error" : undefined
                        }
                        type="email"
                        value={form.email}
                        onChange={(event) =>
                          updateField("email", event.target.value)
                        }
                        className="h-11 border-gray-200 bg-white pl-9 focus-visible:ring-red-600"
                        placeholder="Parent/guardian’s email address"
                      />
                    </div>
                    {fieldErrors.email && (
                      <span
                        id="email-error"
                        aria-live="polite"
                        className="text-xs text-red-600"
                      >
                        {fieldErrors.email}
                      </span>
                    )}
                  </label>
                </div>

                <fieldset
                  className="mt-4 grid gap-2 text-sm font-medium text-gray-700"
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.referralSource)}
                  aria-describedby={
                    fieldErrors.referralSource
                      ? "referral-source-error"
                      : undefined
                  }
                >
                  <legend>
                    How did you hear about us?{" "}
                    <span aria-hidden="true" className="text-red-600">
                      *
                    </span>
                  </legend>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {REFERRAL_SOURCE_OPTIONS.map((option) => {
                      const Icon = REFERRAL_SOURCE_ICONS[option];
                      return (
                        <label
                          key={option}
                          className="flex h-10 min-w-0 cursor-pointer items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 text-xs font-normal outline-none transition-colors hover:border-red-300 focus-within:ring-2 focus-within:ring-red-600"
                        >
                          <input
                            type="radio"
                            name="referralSource"
                            value={option}
                            checked={form.referralSource === option}
                            required
                            onChange={(event) =>
                              updateField("referralSource", event.target.value)
                            }
                            className="h-3.5 w-3.5 shrink-0 accent-red-600"
                          />
                          {typeof Icon === "string" ? (
                            <Image
                              src={Icon}
                              alt=""
                              width={14}
                              height={14}
                              className="h-5 w-5 shrink-0 object-contain rounded-full"
                            />
                          ) : (
                            <Icon
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-gray-500"
                            />
                          )}
                          <span className="truncate">{option}</span>
                        </label>
                      );
                    })}
                  </div>
                  {fieldErrors.referralSource && (
                    <span
                      id="referral-source-error"
                      aria-live="polite"
                      className="text-xs font-normal text-red-600"
                    >
                      {fieldErrors.referralSource}
                    </span>
                  )}
                </fieldset>
              </div>

              {/* LOCATION */}

              <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:p-5">
                <span className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-red-700">
                    <MapPin className="h-3.5 w-3.5" />
                  </span>
                  Your location
                </span>

                <label
                  htmlFor="location"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Neighborhood or city{" "}
                  <span aria-hidden="true" className="text-red-600">
                    *
                  </span>
                </label>

                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                  <Input
                    id="location"
                    name="location"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.location)}
                    aria-describedby={
                      fieldErrors.location ? "location-error" : undefined
                    }
                    value={form.location}
                    autoComplete="off"
                    onChange={(event) =>
                      handleLocationChange(event.target.value)
                    }
                    placeholder="e.g., Kalyani Nagar, Pune"
                    className="h-11 border-gray-200 bg-white pl-9 pr-10 focus-visible:ring-red-600"
                  />

                  {locationLoading && (
                    <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-red-600" />
                  )}

                  {locationSuggestionsOpen && locationSuggestions.length > 0 && (
                    <div
                      role="listbox"
                      aria-label="Location suggestions"
                      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
                    >
                      {locationSuggestions.map((suggestion) => (
                        <button
                          key={suggestion.id}
                          type="button"
                          role="option"
                          aria-selected="false"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => selectLocationSuggestion(suggestion)}
                          className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm text-gray-700 hover:bg-red-50"
                        >
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          <span>{suggestion.displayName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {!locationVerified && locationMessage && (
                  <p className="mt-1.5 text-xs text-gray-500" role="status">
                    {locationMessage}
                  </p>
                )}

                {fieldErrors.location && (
                  <span
                    id="location-error"
                    aria-live="polite"
                    className="mt-1.5 block text-xs text-red-600"
                  >
                    {fieldErrors.location}
                  </span>
                )}

                {locationVerified && (
                  <div
                    className={`mt-3 rounded-xl border p-3 ${
                      trial === "offline"
                        ? "border-green-200 bg-green-50"
                        : "border-blue-200 bg-blue-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          trial === "offline"
                            ? "bg-green-100 text-green-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {trial === "offline" ? (
                          <MapPin className="h-4 w-4" />
                        ) : (
                          <Wifi className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-gray-500">
                            Trial mode
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                              trial === "offline"
                                ? "bg-green-100 text-green-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {trial === "offline" ? (
                              <MapPin className="h-3 w-3" />
                            ) : (
                              <Wifi className="h-3 w-3" />
                            )}

                            {modeLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

                      <p className="text-xs font-semibold leading-relaxed text-red-800">
                        {locationMessage}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* TRIAL VISIT OPTION — offline students only; online trials
                    can't visit HQ so there's nothing to choose between. */}

              {trial === "offline" && (
                <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:p-5">
                  <span className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-red-700">
                      <MapPin className="h-3.5 w-3.5" />
                    </span>
                    Please select any 1 <span aria-hidden="true" className="text-red-600">*</span>
                  </span>

                  <div
                    role="group"
                    aria-label="Preferred trial visit option"
                    aria-required="true"
                    aria-describedby={
                      preferredCenterError ? "preferred-center-error" : undefined
                    }
                    className="grid gap-2"
                  >
                    {TRIAL_VISIT_OPTIONS.map((option) => {
                      const checked = preferredCenter === option.id;

                      return (
                        <label
                          key={option.id}
                          className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-3 text-sm leading-relaxed transition ${
                            checked
                              ? "border-red-700 bg-red-50 text-red-800"
                              : "border-gray-200 bg-white text-gray-700 hover:border-red-200 hover:bg-red-50/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              handlePreferredCenterToggle(option.id)
                            }
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-red-700 focus:ring-red-600"
                          />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>

                  {preferredCenterError && (
                    <span
                      id="preferred-center-error"
                      aria-live="polite"
                      className="mt-2 block text-xs text-red-600"
                    >
                      {preferredCenterError}
                    </span>
                  )}
                </div>
              )}

              {/* NOTICE */}

              {notice && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-md p-3 text-sm ${
                    notice.type === "success"
                      ? "bg-green-50 text-green-800"
                      : "bg-red-50 text-red-800"
                  }`}
                >
                  {notice.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}

                  {notice.message}
                </div>
              )}

              {/* NEXT BUTTON */}

              <Button
                type="button"
                onClick={handleNextFromStep1}
                disabled={savingLead || locationLoading}
                className="h-12 rounded-full bg-[#a81b1e] text-white shadow-[0_6px_18px_-4px_rgba(168,27,30,0.55)] transition hover:-translate-y-0.5 hover:bg-[#8f1518]"
              >
                {locationLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Finding nearest center...
                  </>
                ) : savingLead ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : trial === "offline" &&
                  preferredCenter === "unable-to-visit-hq" ? (
                  "Submit"
                ) : (
                  <>
                    Next: pick a slot
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
              </div>}
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 2                                                          */}
          {/* ============================================================== */}

          {step === 2 && (
            <div className="grid gap-4">
              {/* MODE SUMMARY */}

              {manageToken && selectedManagedBooking && (
                <div className="grid gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-950">
                  <div>
                    <p className="font-semibold">Your current trial booking</p>
                    <p className="mt-1">
                      {selectedManagedBooking.studentName}: {selectedManagedBooking.trialDate
                        ? new Date(`${selectedManagedBooking.trialDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
                        : "Schedule pending"}
                      {selectedManagedBooking.trialTime ? ` at ${selectedManagedBooking.trialTime}` : ""}
                      {` · ${selectedManagedBooking.trialMode === "offline" ? selectedManagedBooking.locationName : "Online"}`}
                    </p>
                    <p className="mt-1 text-xs text-green-800">Select a new available date and time below to reschedule.</p>
                  </div>
                  {managedBookings.length > 1 && (
                    <label className="grid gap-1 text-xs font-semibold text-green-950">
                      Choose which booking to manage
                      <select
                        value={selectedManagedBooking.id}
                        onChange={(event) => chooseManagedBooking(event.target.value)}
                        className="h-10 rounded-md border border-green-300 bg-white px-3 text-sm"
                      >
                        {managedBookings.map((booking) => (
                          <option key={booking.id} value={booking.id}>
                            {booking.studentName} · {booking.trialDate} {booking.trialTime}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <Button
                    type="button"
                    onClick={() => void connectGoogleCalendar()}
                    disabled={calendarConnecting}
                    className="h-10 w-full rounded-lg bg-white text-green-950 shadow-sm hover:bg-green-100"
                  >
                    <CalendarPlus className="mr-2 size-4" />
                    {calendarConnecting ? "Connecting…" : "Add to Google Calendar"}
                  </Button>
                  {manageMessage && manageError && <p role="alert" className="text-sm text-red-700">{manageMessage}</p>}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div className="flex items-center gap-3">
                  {trial === "offline" ? (
                    <MapPin className="h-5 w-5 text-green-700" />
                  ) : (
                    <Wifi className="h-5 w-5 text-blue-700" />
                  )}

                  <div>
                    <p className="text-xs text-gray-500">Trial mode</p>

                    <p className="text-sm font-bold text-gray-900">
                      {modeLabel}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs text-gray-500">Location</p>

                  <p className="text-sm font-semibold text-gray-900">
                    {locationLabel}
                  </p>
                </div>
              </div>

              {/* SCHEDULE LABEL */}

              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">
                <CalendarCheck className="h-3.5 w-3.5 text-red-700" />
                Schedule{" "}
                <span aria-hidden="true" className="text-red-600">
                  *
                </span>
              </span>

              {/* CALENDAR + SLOTS */}

              {isManualSchedule ? (
                <div
                  role="group"
                  aria-label="Preferred trial date and time"
                  aria-required="true"
                  className="grid gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-2"
                >
                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Preferred date{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <Input
                      type="date"
                      min={toLocalISODate(minBookableDate)}
                      value={requestedTrialDate}
                      onChange={(event) =>
                        setRequestedTrialDate(event.target.value)
                      }
                      required
                      aria-required="true"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-gray-700">
                    <span>
                      Preferred time{" "}
                      <span aria-hidden="true" className="text-red-600">
                        *
                      </span>
                    </span>
                    <Input
                      type="time"
                      value={requestedTrialTime}
                      onChange={(event) =>
                        setRequestedTrialTime(event.target.value)
                      }
                      required
                      aria-required="true"
                    />
                  </label>
                  <p className="text-xs text-gray-500 sm:col-span-2">
                    This is a preferred schedule request, not a confirmed
                    booking. Our counsellor will confirm availability.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsManualSchedule(false);
                      setNotice(null);
                    }}
                    className="sm:col-span-2"
                  >
                    Choose an available slot instead
                  </Button>
                </div>
              ) : (
                <div
                  role="group"
                  aria-label="Trial date and time"
                  aria-required="true"
                  className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start"
                >
                  <div className="flex justify-center rounded-xl border border-gray-200 p-2">
                    <Calendar
                      mode="single"
                      selected={selectedDate}
                      modifiers={{
                        available: (calendarDate) =>
                          !isDateDisabledForMode(calendarDate),
                      }}
                      modifiersClassNames={{
                        available:
                          "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded-full",
                        selected:
                          "bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white rounded-full",
                      }}
                      onSelect={(date) => {
                        if (!date || Number.isNaN(date.getTime())) {
                          setSelectedDate(undefined);
                          setSelectedTime(null);
                          return;
                        }

                        setSelectedDate(date);
                        setSelectedTime(null);
                        setNotice(null);
                      }}
                      disabled={(date) =>
                        Boolean(availabilityError) ||
                        isDateDisabledForMode(date)
                      }
                      defaultMonth={new Date()}
                      onMonthChange={setVisibleMonth}
                      className="rounded-md"
                    />
                  </div>

                  <div className="grid content-start gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                    {availabilityError && (
                      <p role="alert" className="text-sm text-red-700">
                        {availabilityError}
                      </p>
                    )}
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                        <Clock3 className="h-4 w-4 text-red-700" />
                        Select a time <span aria-hidden="true" className="text-red-600">*</span>
                      </h3>
                      <p className="mt-1 text-xs text-gray-500">
                        {selectedDate
                          ? selectedDate.toLocaleDateString("en-IN", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })
                          : "Choose a date to see available times"}
                      </p>
                    </div>

                    {selectedDate ? (
                      activeSlots.length ? (
                        <div className="grid gap-2">
                          {activeSlots.map((time) => (
                            <button
                              key={time}
                              type="button"
                              onClick={() => {
                                setSelectedTime(time);
                                setNotice(null);
                                track("free_trial_slot_selected", { mode: trial });
                              }}
                              aria-pressed={selectedTime === time}
                              className={`flex min-h-12 items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 ${
                                selectedTime === time
                                  ? "border-red-700 bg-red-50 text-red-800 shadow-sm"
                                  : "border-gray-200 bg-white text-gray-700 hover:border-red-300 hover:bg-red-50/70"
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <Clock3
                                  className={`h-4 w-4 ${
                                    selectedTime === time
                                      ? "text-red-700"
                                      : "text-gray-400"
                                  }`}
                                />
                                {formatTrialTime(time)}
                              </span>
                              {selectedTime === time && (
                                <CheckCircle2 className="h-4 w-4 text-red-700" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded-lg border border-dashed border-gray-300 bg-white px-3 py-4 text-center text-sm text-gray-500">
                          No slots available for this mode.
                        </p>
                      )
                    ) : (
                      <div className="rounded-lg border border-dashed border-gray-300 bg-white px-3 py-5 text-center text-sm text-gray-500">
                        Pick a date to see available time slots.
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setIsManualSchedule(true);
                        setSelectedDate(undefined);
                        setSelectedTime(null);
                        setNotice(null);
                      }}
                      className="mt-1 w-full justify-center"
                    >
                      Other date &amp; time
                    </Button>
                  </div>
                </div>
              )}

              {/* NOTICE */}

              {notice && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-md p-3 text-sm ${
                    notice.type === "success"
                      ? "bg-green-50 text-green-800"
                      : "bg-red-50 text-red-800"
                  }`}
                >
                  {notice.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}

                  {notice.message}
                </div>
              )}

              {/* ACTIONS */}

              <div className="flex gap-3">
                {!manageToken && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    className="h-12 flex-1 rounded-full"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                  </Button>
                )}

                <Button
                  type="submit"
                  disabled={
                    submitting ||
                    (!isManualSchedule &&
                      (availabilityLoading ||
                        Boolean(availabilityError) ||
                        !selectedDate ||
                        !selectedTime)) ||
                    (isManualSchedule &&
                      (!requestedTrialDate || !requestedTrialTime))
                  }
                  className={`h-12 rounded-full bg-[#a81b1e] text-white hover:bg-[#8f1518] ${manageToken ? "flex-1" : "flex-[2]"}`}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : manageToken ? (
                    "Reschedule trial"
                  ) : isManualSchedule ? (
                    "Send preferred schedule"
                  ) : (
                    "Submit registration"
                  )}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* ------------------------------------------------------------------ */}
      {/* SUCCESS MODAL                                                       */}
      {/* ------------------------------------------------------------------ */}

      <Modal
        isOpen={successOpen}
        onClose={() => setSuccessOpen(false)}
        showHeader={false}
        className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border-none bg-white p-0 text-center"
      >
        <div className="flex flex-col items-center gap-4 px-6 pb-6 pt-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-50">
            <CheckCircle2 className="h-9 w-9 text-green-600" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-gray-900">{successTitle}</h2>

            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-600">
              {successMessage}
            </p>
          </div>

          {successTitle === "Booking Confirmed!" && calendarBooking && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void connectGoogleCalendar(calendarBooking.token)}
              disabled={calendarConnecting}
              className="h-11 w-full rounded-full border-green-700 text-green-800 hover:bg-green-50"
            >
              <CalendarPlus className="mr-2 size-4" />
              {calendarConnecting ? "Connecting…" : "Add trial to Google Calendar"}
            </Button>
          )}
          {calendarConnectMessage && successTitle === "Booking Confirmed!" && (
            <p role="alert" className="text-sm text-red-700">{calendarConnectMessage}</p>
          )}

          <div className="flex w-full flex-col gap-2">
            <Button
              type="button"
              onClick={() => setSuccessOpen(false)}
              className="h-11 w-full rounded-full bg-[#a81b1e] text-white hover:bg-[#8f1518]"
            >
              Done
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSuccessOpen(false);
                resetDialogState();
                setOpen(true);
              }}
              className="h-11 w-full rounded-full border-[#a81b1e] text-[#a81b1e] hover:bg-red-50"
            >
              Book For Another Child
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
};

export default HeroSection;
