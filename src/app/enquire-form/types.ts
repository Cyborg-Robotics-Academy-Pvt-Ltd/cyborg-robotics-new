export type LocationType = "online" | "offline";

/**
 * Trial Status
 *
 * Whether the trial was booked,
 * attended, missed, moved, or
 * cancelled.
 */
export type TrialStatus = "" | "booked" | "show" | "no-show" | "reschedule" | "cancelled";

/**
 * Lead Temp
 *
 * How warm the lead currently is.
 */
export type LeadTemp = "" | "hot" | "warm" | "cold";

/**
 * Lead Outcome
 *
 * Where the lead currently stands
 * in the funnel.
 */
export type LeadOutcome = "" | "opened" | "closed" | "nurture" | "later" | "joined";

/**
 * A single logged follow-up.
 *
 * `remark` is the note for this specific follow-up. The rest are a
 * snapshot of the registration's state at the moment the follow-up
 * was logged — captured because status/leadTemp/leadOutcome/remarks
 * are overwritten in place on the registration itself, so without
 * this snapshot there'd be no way to see what they were at the time.
 */
export type FollowUpEntry = {
  date: string;
  createdAt?: string;
  updatedAt?: string;
  /** The authenticated account that saved this follow-up. */
  updatedBy?: string;
  updatedByEmail?: string;
  remark: string;
  status?: TrialStatus;
  leadTemp?: LeadTemp;
  leadOutcome?: LeadOutcome;
  counsellorRemark?: string;
  closeRemark?: string;
};

export type RegistrationActivityEntry = {
  id: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  createdAt: string;
  updatedBy: string;
  updatedByEmail?: string;
};

export type TrialRegistration = {
  id: string;
  bookingOrigin?: "direct" | "follow-up";
  assignedTo?: string | null;
  assignedToName?: string | null;
  assignedToEmail?: string | null;

  studentName: string;
  age: number;
  contactNumber: string;
  email: string;
  programInterest: string;
  referralSource: string;

  trialDate: string;
  trialTime: string;
  /** Date and time requested by the parent before a booking is confirmed. */
  requestedTrialDate?: string;
  requestedTrialTime?: string;
  /** Date and time requested by the parent before a booking is confirmed. */
  requestedTrialDate?: string;
  requestedTrialTime?: string;
  trialConfirmationEmailSentAt: number | null;

  /**
   * Actual location entered by the user.
   *
   * Examples:
   * "Wagholi, Pune"
   * "Kharadi"
   * "Pune"
   */
  location: string;

  /**
   * Backend calculated mode.
   */
  trialMode: LocationType;

  /**
   * Backend calculated center ID.
   */
  locationId: string | null;

  /**
   * Backend calculated offline center name.
   */
  locationName: string;

  /**
   * The visit option selected before booking a trial slot.
   */
  preferredCenter: string | null;

  /**
   * Center selected by sales after contacting an enquiry that cannot visit HQ.
   */
  salesSelectedCenter: string | null;

  /**
   * Trial Status.
   *
   * booked / show / no-show / reschedule / cancelled
   */
  status: TrialStatus;

  remark: string;

  /**
   * Only meaningful when status === "show".
   */
  counsellorRemark: string;

  /**
   * Hot / Warm / Cold.
   */
  leadTemp: LeadTemp;

  /**
   * Next scheduled follow-up date (YYYY-MM-DD).
   */
  nextFollowUpDate: string;

  /**
   * History of logged follow-ups.
   */
  followUpHistory: FollowUpEntry[];
  activityHistory?: RegistrationActivityEntry[];

  /**
   * Opened / Closed / Nurture / Later.
   */
  leadOutcome: LeadOutcome;

  /**
   * Only meaningful when leadOutcome === "closed".
   */
  closeRemark: string;

  dateOfRegistration: string;
  createdAt: number;
};

/* =========================================================
   SORT / FILTER TYPES
========================================================= */

export type SortField = "studentName" | "trialDate" | "createdAt";
export type SortDir = "asc" | "desc";

export type LocationFilter = "all" | "online" | "offline";
export type CenterFilter =
  | "all"
  | "unable-to-visit-hq"
  | "kalyani-nagar-pune"
  | "kharadi-pune"
  | "magarpatta-pune";
export type LeadTempFilter = "all" | LeadTemp;
export type LeadOutcomeFilter = "all" | LeadOutcome;

export type EditDraft = {
  studentName: string;
  age: string;
  contactNumber: string;
  email: string;
  trialDate: string;
  trialTime: string;
  location: string;
};
