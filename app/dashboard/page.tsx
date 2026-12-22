"use client";
// app/dashboard/page.tsx

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Outfit } from "next/font/google";
import {
  Eye,
  Headphones,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Umbrella,
  Wallet,
  X,
} from "lucide-react";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { apiClient } from "@/lib/api";
import { clearTokens, getUserId } from "@/lib/auth";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const display = Outfit({ subsets: ["latin"], weight: ["600", "800"] });

// One entry per tab. Change names here if your backend uses different ones.
const RESOURCES = {
  lost: {
    title: "Lost Items",
    singular: "Lost Item",
    endpoint: "/lost-items",
    idKey: "lost_item_id",
    dateKey: "date_lost",
    dateLabel: "Date Lost",
    userKey: "user_id",
    userLabel: "Reported By (User ID)",
    defaultStatus: "lost",
    addLabel: "Report lost item",
    statuses: ["lost", "found", "claimed"],
    tag: "bg-[#0F766E] text-white",
  },
  found: {
    title: "Found Items",
    singular: "Found Item",
    endpoint: "/found-items",
    idKey: "found_item_id",
    dateKey: "date_found",
    dateLabel: "Date Found",
    userKey: "found_by",
    userLabel: "Found By (User ID)",
    defaultStatus: "unclaimed",
    addLabel: "Log found item",
    statuses: ["unclaimed", "claimed", "returned"],
    tag: "bg-[#0F766E] text-white",
  },
} as const;

type ResourceKey = keyof typeof RESOURCES;
type Resource = (typeof RESOURCES)[ResourceKey];

interface BaseItem {
  item_name: string;
  description: string;
  status: string;
  created_at?: string;
}

interface LostItem extends BaseItem {
  lost_item_id: number;
  date_lost: string;
  user_id?: number;
}

interface FoundItem extends BaseItem {
  found_item_id: number;
  date_found: string;
  found_by?: number;
}

type Item = LostItem | FoundItem;
type ApiEnvelope<T> = T | { data: T };

interface FormState {
  item_name: string;
  description: string;
  date: string;
  status: string;
}

const getItemId = (item: Item, resource: Resource): number =>
  resource.idKey === "lost_item_id"
    ? (item as LostItem).lost_item_id
    : (item as FoundItem).found_item_id;

const getItemDate = (item: Item, resource: Resource): string =>
  resource.dateKey === "date_lost"
    ? (item as LostItem).date_lost
    : (item as FoundItem).date_found;

const getItemUserId = (item: Item, resource: Resource): number | undefined =>
  resource.userKey === "user_id"
    ? (item as LostItem).user_id
    : (item as FoundItem).found_by;

// Format as YYYY-MM-DD without shifting date-only or UTC-midnight values
const toDateInput = (value?: string | null): string => {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.\d+)?Z$/i.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-CA");
};

const displayValue = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "N/A";
  return String(value);
};

// Accepts either a plain response or one wrapped in { data: ... }
function unwrap<T>(res: ApiEnvelope<T>): T {
  if (res && typeof res === "object" && "data" in res && res.data !== undefined) {
    return res.data;
  }
  return res as T;
}

const getErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof Error && err.message) return err.message;
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string" &&
    (err as { message: string }).message
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
};

// "2026-12-14" -> "Dec 14, 2026" (built from parts so the day never shifts)
const formatDate = (value?: string | null): string => {
  const iso = toDateInput(value);
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

// One teal tint for every status; the label says which is which
const statusStyle =
  "border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200";


// Claim tags hanging on strings; they swing once when the page opens
function HangingTags({ className }: { className: string }) {
  const tags = [
    { Icon: Umbrella, color: "bg-[#FF8A5B] text-[#3B1204]", string: "h-6" },
    { Icon: KeyRound, color: "bg-[#FFC94D] text-[#3D2A00]", string: "h-12" },
    { Icon: Headphones, color: "bg-[#5EEAD4] text-[#042F2E]", string: "h-8" },
    { Icon: Wallet, color: "bg-[#C4B5FD] text-[#2E1065]", string: "h-14" },
  ];
  return (
    <div aria-hidden="true" className={`pointer-events-none gap-4 ${className}`}>
      <style>{`@keyframes tag-swing{0%{transform:rotate(9deg)}30%{transform:rotate(-6deg)}55%{transform:rotate(4deg)}80%{transform:rotate(-2deg)}100%{transform:rotate(0)}}`}</style>
      {tags.map(({ Icon, color, string }, i) => (
        <div
          key={i}
          className="flex origin-top flex-col items-center motion-safe:[animation:tag-swing_2.4s_ease-in-out]"
        >
          <span className={`w-px bg-white/50 ${string}`} />
          <span
            className={`flex h-20 w-14 flex-col items-center justify-between pb-3 pt-3 shadow-lg [clip-path:polygon(50%_0,100%_18%,100%_100%,0_100%,0_18%)] ${color}`}
          >
            <span className="h-2 w-2 rounded-full bg-[#2B3038]" />
            <Icon className="h-7 w-7" />
          </span>
        </div>
      ))}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyle}`}
    >
      {status || "N/A"}
    </span>
  );
}

// The record number, drawn as a paper claim tag with a punched hole
function ClaimTag({ id, className }: { id: number; className: string }) {
  return (
    <span
      className={`relative inline-flex h-9 min-w-[4.5rem] shrink-0 items-center justify-end pl-7 pr-3 text-sm font-bold tabular-nums [clip-path:polygon(14px_0,100%_0,100%_100%,14px_100%,0_50%)] ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute left-3 h-2 w-2 rounded-full bg-white dark:bg-[#212429]"
      />
      #{id}
    </span>
  );
}

// Centered popup built on <dialog>, so focus trapping and Escape come for free
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Start in the first field so typing can begin right away
    dialog?.querySelector("input")?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      className="m-auto h-fit max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-0 text-[#24272C] shadow-2xl backdrop:bg-[#24272C]/50 dark:bg-[#212429] dark:text-zinc-100"
    >
      <div className="flex items-center justify-between gap-4 bg-[#24272C] px-6 py-5 text-white">
        <h2 className={`${display.className} text-xl font-semibold`}>{title}</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close window"
          className="text-white hover:bg-white/15 hover:text-white"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}

function ItemManager({ resource }: { resource: Resource }) {
  const { title, singular, endpoint, dateKey, dateLabel, userKey, userLabel } =
    resource;
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const emptyForm: FormState = {
    item_name: "",
    description: "",
    date: "",
    status: resource.defaultStatus,
  };

  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  // Guard against stale async responses and updates after unmount/tab switch
  const mountedRef = useRef(true);
  const fetchSeqRef = useRef(0);
  const viewSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  const updateField = <K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const fetchItems = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await apiClient<ApiEnvelope<Item[]>>(endpoint, {
        method: "GET",
        requiresAuth: true,
      });
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;
      const list = unwrap(res);
      setItems(Array.isArray(list) ? list : []);
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;
      setSuccess("");
      setError(getErrorMessage(err, `Failed to fetch ${title.toLowerCase()}.`));
    } finally {
      if (mountedRef.current && seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [endpoint, title]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const closeDetails = () => {
    viewSeqRef.current++;
    setViewingId(null);
    setSelected(null);
  };

  const handleView = async (id: number) => {
    const seq = ++viewSeqRef.current;
    clearMessages();
    setConfirmDeleteId(null);
    setViewingId(id);
    try {
      const res = await apiClient<ApiEnvelope<Item>>(`${endpoint}/${id}`, {
        method: "GET",
        requiresAuth: true,
      });
      if (!mountedRef.current || seq !== viewSeqRef.current) return;
      setSelected(unwrap(res));
    } catch (err: unknown) {
      if (!mountedRef.current || seq !== viewSeqRef.current) return;
      setError(getErrorMessage(err, "Failed to load details."));
    } finally {
      if (mountedRef.current && seq === viewSeqRef.current) {
        setViewingId(null);
      }
    }
  };

  const openForm = (item: Item | null) => {
    clearMessages();
    closeDetails();
    setConfirmDeleteId(null);
    setEditing(item);
    setForm(
      item
        ? {
            item_name: item.item_name ?? "",
            description: item.description ?? "",
            date: toDateInput(getItemDate(item, resource)),
            status: item.status ?? "",
          }
        : emptyForm
    );
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();

    // On update, keep the original reporter; fall back to current user if missing
    const userId =
      (editing ? getItemUserId(editing, resource) : undefined) ?? getUserId();
    if (
      userId === null ||
      userId === undefined ||
      String(userId).trim() === "" ||
      Number.isNaN(Number(userId))
    ) {
      setError("Unable to determine user ID. Please log in again.");
      return;
    }

    const editingId = editing ? getItemId(editing, resource) : null;
    setSubmitting(true);
    try {
      await apiClient(
        editingId !== null ? `${endpoint}/${editingId}` : endpoint,
        {
          method: editingId !== null ? "PUT" : "POST",
          requiresAuth: true,
          body: JSON.stringify({
            item_name: form.item_name.trim(),
            description: form.description.trim(),
            [dateKey]: form.date,
            status: form.status.trim(),
            [userKey]: Number(userId),
          }),
        }
      );
      if (!mountedRef.current) return;
      setSuccess(
        `${singular} ${editingId !== null ? "updated" : "created"} successfully.`
      );
      closeForm();
      await fetchItems();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(getErrorMessage(err, "Operation failed."));
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleDelete = async (id: number) => {
    clearMessages();
    setDeletingId(id);
    try {
      await apiClient(`${endpoint}/${id}`, {
        method: "DELETE",
        requiresAuth: true,
      });
      if (!mountedRef.current) return;
      if (selected && getItemId(selected, resource) === id) closeDetails();
      if (editing && getItemId(editing, resource) === id) closeForm();
      setConfirmDeleteId(null);
      setSuccess(`${singular} #${id} deleted successfully.`);
      await fetchItems();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(getErrorMessage(err, "Failed to delete."));
    } finally {
      if (mountedRef.current) {
        setDeletingId(null);
      }
    }
  };

  const editingId = editing ? getItemId(editing, resource) : null;

  // Search and status filter work on the records already loaded
  const statusKey = (value?: string) => (value ?? "").trim().toLowerCase();
  const statusOptions = Array.from(
    new Set([...resource.statuses, ...items.map((i) => statusKey(i.status))])
  ).filter(Boolean);
  const countFor = (status: string) =>
    items.filter((i) => statusKey(i.status) === status).length;
  const needle = query.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (statusFilter === "all" || statusKey(i.status) === statusFilter) &&
      `${i.item_name ?? ""} ${i.description ?? ""} #${getItemId(i, resource)}`
        .toLowerCase()
        .includes(needle)
  );

  const fieldClass = "bg-white dark:bg-[#17191D]";
  const primaryClass =
    "bg-[#0F766E] text-white hover:bg-[#115E59] dark:bg-[#2DD4BF] dark:text-[#042F2E] dark:hover:bg-[#5EEAD4]";

  const errorBanner = error && (
    <div
      role="alert"
      className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
    >
      {error}
    </div>
  );

  return (
    <div className="space-y-4">
      {!isFormOpen && errorBanner}
      {success && (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {success}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, description or #number"
            aria-label={`Search ${title.toLowerCase()}`}
            className={`h-10 pl-9 ${fieldClass}`}
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={fetchItems}
            disabled={loading}
            aria-label="Refresh list"
            className={`h-10 ${fieldClass}`}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button
            type="button"
            onClick={() => openForm(null)}
            className={`h-10 flex-1 font-semibold ${primaryClass}`}
          >
            <Plus className="mr-2 h-4 w-4" />
            {resource.addLabel}
          </Button>
        </div>
      </div>

      <div
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        role="group"
        aria-label="Filter by status"
      >
        {["all", ...statusOptions].map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={statusFilter === status}
            onClick={() => setStatusFilter(status)}
            className={`rounded-2xl border px-4 py-3 text-left shadow-md transition-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0D9488] motion-safe:hover:-translate-y-1 ${
              statusFilter === status
                ? "border-[#0F766E] bg-[#0F766E] text-white"
                : "border-teal-200 bg-white text-[#0F766E] hover:bg-teal-50 dark:border-teal-900 dark:bg-[#212429] dark:text-[#5EEAD4] dark:hover:bg-teal-950"
            }`}
          >
            <span className={`${display.className} block text-3xl font-extrabold tabular-nums`}>
              {status === "all" ? items.length : countFor(status)}
            </span>
            <span className="block text-sm font-semibold capitalize">
              {status === "all" ? "All items" : status}
            </span>
          </button>
        ))}
      </div>

      <section
        aria-label={title}
        className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#212429]"
      >
        {loading || visible.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className={`${display.className} text-lg font-semibold`}>
              {loading
                ? "Loading..."
                : items.length > 0
                  ? "No matching items"
                  : error
                    ? "The list didn't load"
                    : `No ${title.toLowerCase()} yet`}
            </p>
            {!loading && (
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {items.length > 0
                  ? "Try another search word or choose a different status."
                  : error
                    ? "Use the refresh button to try again."
                    : `Select "${resource.addLabel}" to add the first one.`}
              </p>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {visible.map((item) => {
              const id = getItemId(item, resource);
              const isConfirming = confirmDeleteId === id;
              const isDeleting = deletingId === id;

              return (
                <li
                  key={id}
                  className={`flex flex-col gap-3 border-l-[6px] border-l-[#0F766E] px-4 py-4 transition-colors hover:bg-teal-50 dark:hover:bg-white/5 sm:px-5 md:flex-row md:items-center`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <ClaimTag id={id} className={resource.tag} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-semibold">{item.item_name}</h3>
                        <StatusPill status={item.status} />
                      </div>
                      <p className="truncate text-sm text-zinc-600 dark:text-zinc-400">
                        {item.description}
                      </p>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400">
                        {dateLabel}: {formatDate(getItemDate(item, resource)) || "N/A"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 justify-end gap-1">
                    {isConfirming ? (
                      <>
                        <span className="self-center pr-2 text-sm font-medium">
                          Delete this item?
                        </span>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isDeleting}
                          onClick={() => handleDelete(id)}
                        >
                          {isDeleting ? "Deleting..." : "Delete"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={viewingId === id || isDeleting}
                          onClick={() => handleView(id)}
                        >
                          <Eye className="mr-1 h-4 w-4" />
                          {viewingId === id ? "Loading..." : "View"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isDeleting}
                          onClick={() => openForm(item)}
                        >
                          <Pencil className="mr-1 h-4 w-4" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(id)}
                          className="text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:text-rose-300 dark:hover:bg-rose-950"
                        >
                          <Trash2 className="mr-1 h-4 w-4" />
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isFormOpen && (
        <Modal
          title={editingId !== null ? `Edit ${singular} #${editingId}` : resource.addLabel}
          onClose={closeForm}
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            {errorBanner}
            <div className="space-y-2">
              <Label htmlFor="item_name">Item name</Label>
              <Input
                id="item_name"
                type="text"
                placeholder="Black umbrella"
                value={form.item_name}
                onChange={(e) => updateField("item_name", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                rows={4}
                placeholder="Color, brand, marks, and where it was last seen"
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date">{dateLabel}</Label>
              <Input
                id="date"
                type="date"
                value={form.date}
                onChange={(e) => updateField("date", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Input
                id="status"
                type="text"
                value={form.status}
                onChange={(e) => updateField("status", e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-2">
                {resource.statuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => updateField("status", status)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9488] ${statusStyle}`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeForm}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className={primaryClass}>
                {submitting
                  ? "Saving..."
                  : editingId !== null
                    ? "Save changes"
                    : resource.addLabel}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {selected && (
        <Modal title={`${singular} details`} onClose={closeDetails}>
          <div className="flex items-center justify-between gap-3">
            <ClaimTag id={getItemId(selected, resource)} className={resource.tag} />
            <StatusPill status={selected.status} />
          </div>
          <h3 className={`${display.className} mt-4 break-words text-2xl font-semibold`}>
            {displayValue(selected.item_name)}
          </h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-zinc-700 dark:text-zinc-300">
            {displayValue(selected.description)}
          </p>
          <dl className="mt-6 divide-y divide-dashed divide-zinc-300 border-y border-dashed border-zinc-300 text-sm dark:divide-zinc-700 dark:border-zinc-700">
            {[
              { label: dateLabel, value: formatDate(getItemDate(selected, resource)) },
              { label: userLabel, value: getItemUserId(selected, resource) },
              { label: "Created At", value: formatDate(selected.created_at) },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
                <dd className="text-right font-semibold">{displayValue(value)}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </div>
  );
}

// Full-screen spinner that also blocks clicks while we wait
function LoadingOverlay({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#2B3038]/85 text-white"
    >
      <span
        aria-hidden="true"
        className="h-14 w-14 animate-spin rounded-full border-4 border-white/25 border-t-[#5EEAD4]"
      />
      <p className="text-lg font-semibold">{label}</p>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { isChecking } = useAuthGuard({ requireAuth: true });
  const [tab, setTab] = useState<ResourceKey>("lost");

  const [loggingOut, setLoggingOut] = useState(false);
  useLayoutEffect(() => () => setLoggingOut(false), []);

  const handleLogout = () => {
    setLoggingOut(true);
    // Logging out is instant, so pause briefly to let the spinner be seen
    setTimeout(() => {
      clearTokens();
      router.push(CONFIG.ROUTES.LOGIN);
    }, 800);
  };

  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Verifying session...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EDEEF0] text-[#24272C] dark:bg-[#17191D] dark:text-zinc-100">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#2B3038] via-[#2F4A52] to-[#0F766E] text-white">
        <HangingTags className="absolute right-[max(11rem,calc(50%-19rem))] top-0 hidden lg:flex" />
        <div className="relative mx-auto max-w-5xl px-4 pt-8 md:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className={`${display.className} text-4xl font-extrabold tracking-tight md:text-5xl`}>
                Lost and Found
              </h1>
              <p className="mt-1 font-medium">Report, track and return belongings.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={handleLogout}
              className="shrink-0 whitespace-nowrap text-white hover:bg-white/10 hover:text-white"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Log out
            </Button>
          </div>

          <nav className="mt-6 flex gap-1" aria-label="Item lists">
            {(Object.keys(RESOURCES) as ResourceKey[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                onClick={() => setTab(key)}
                className={`${display.className} rounded-t-xl px-5 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#5EEAD4] ${
                  tab === key
                    ? "bg-[#EDEEF0] text-[#24272C] shadow-[inset_0_4px_0_#14B8A6] dark:bg-[#17191D] dark:text-zinc-100"
                    : "hover:bg-white/10"
                }`}
              >
                {RESOURCES[key].title}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {loggingOut && <LoadingOverlay label="Logging out..." />}

      <main className="mx-auto max-w-5xl px-4 py-6 md:px-8">
        {/* key resets the form, filters and messages when switching tabs */}
        <ItemManager key={tab} resource={RESOURCES[tab]} />
      </main>
    </div>
  );
}