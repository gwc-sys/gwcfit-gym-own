export function formatMoney(cents?: number | null, currency = "INR"): string {
  if (cents == null) return "Custom";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(0)}`;
  }
}

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(parsed);
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.ceil((parsed.getTime() - Date.now()) / 86_400_000);
}

export function roleLabel(role?: string | null): string {
  if (!role) return "—";
  const labels: Record<string, string> = {
    super_admin: "Super Admin",
    gym_owner: "Gym Owner",
    receptionist: "Receptionist",
    trainer: "Trainer",
    member: "Member",
  };
  return labels[role] || role.replaceAll("_", " ");
}

export function errorMessage(error: unknown, fallback = "Unable to complete request."): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
