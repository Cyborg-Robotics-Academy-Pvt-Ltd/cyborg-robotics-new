export type EnquirySavedView = "needs-slot" | "today" | "duplicates";

export type EnquirySavedViewFilters = {
  statusFilter: string;
  trialDateFilter: string;
  duplicatesOnly: boolean;
};

export function getEnquirySavedViewFilters(
  view: EnquirySavedView,
  today: string,
): EnquirySavedViewFilters {
  return {
    statusFilter: view === "needs-slot" ? "not-booked" : "all",
    trialDateFilter: view === "today" ? today : "",
    duplicatesOnly: view === "duplicates",
  };
}
