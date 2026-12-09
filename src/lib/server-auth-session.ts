export async function clearServerAuthSession() {
  const response = await fetch("/api/auth/session", { method: "DELETE" });
  if (!response.ok) {
    throw new Error("Could not clear the secure server session.");
  }
}
