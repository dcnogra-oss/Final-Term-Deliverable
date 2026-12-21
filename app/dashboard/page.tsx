"use client";
// app/dashboard/page.tsx

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, LogOut, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { apiClient } from "@/lib/api";
import { clearTokens, getUserId } from "@/lib/auth";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

function ItemManager({ resource }: { resource: Resource }) {
  const { title, singular, endpoint, dateKey, dateLabel, userKey, userLabel } =
    resource;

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

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="p-3 text-sm text-red-600 bg-red-50 dark:bg-red-950/50 rounded-md border border-red-200 dark:border-red-900"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="p-3 text-sm text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 rounded-md border border-emerald-200 dark:border-emerald-900"
        >
          {success}
        </div>
      )}

      {isFormOpen && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle>
              {editingId !== null
                ? `Update ${singular} #${editingId}`
                : `New ${singular}`}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={closeForm}
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="item_name">Item Name</Label>
                  <Input
                    id="item_name"
                    type="text"
                    value={form.item_name}
                    onChange={(e) => updateField("item_name", e.target.value)}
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
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    rows={3}
                    value={form.description}
                    onChange={(e) => updateField("description", e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={closeForm}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? "Saving..."
                    : editingId !== null
                      ? "Save Changes"
                      : "Create"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {selected && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle>
              {singular} Details (#{getItemId(selected, resource)})
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={closeDetails}
              aria-label="Close details"
            >
              <X className="w-4 h-4" />
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            {[
              { label: "Item Name", value: displayValue(selected.item_name) },
              {
                label: dateLabel,
                value: displayValue(toDateInput(getItemDate(selected, resource))),
              },
              { label: "Status", value: displayValue(selected.status) },
              {
                label: userLabel,
                value: displayValue(getItemUserId(selected, resource)),
              },
              {
                label: "Created At",
                value: displayValue(toDateInput(selected.created_at)),
              },
              {
                label: "Description",
                value: displayValue(selected.description),
                className: "col-span-2 md:col-span-3 whitespace-pre-wrap",
              },
            ].map(({ label, value, className }) => (
              <div key={label} className={className}>
                <span className="text-muted-foreground block">{label}</span>
                <span className="font-medium">{value}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>Records from GET {endpoint}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={fetchItems}
              disabled={loading}
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button type="button" onClick={() => openForm(null)}>
              <Plus className="w-4 h-4 mr-2" />
              Add {singular}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Item Name</TableHead>
                  <TableHead>{dateLabel}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="h-24 text-center text-muted-foreground"
                    >
                      {loading ? "Loading..." : "No records found."}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => {
                    const id = getItemId(item, resource);
                    const isConfirming = confirmDeleteId === id;
                    const isDeleting = deletingId === id;

                    return (
                      <TableRow key={id}>
                        <TableCell className="font-medium">{id}</TableCell>
                        <TableCell>{item.item_name}</TableCell>
                        <TableCell>
                          {toDateInput(getItemDate(item, resource)) || "-"}
                        </TableCell>
                        <TableCell>{item.status}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={viewingId === id || isDeleting}
                              onClick={() => handleView(id)}
                            >
                              <Eye className="w-4 h-4 mr-1" />
                              {viewingId === id ? "Loading..." : "Read"}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isDeleting}
                              onClick={() => openForm(item)}
                            >
                              <Pencil className="w-4 h-4 mr-1" />
                              Update
                            </Button>
                            {isConfirming ? (
                              <>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={isDeleting}
                                  onClick={() => handleDelete(id)}
                                >
                                  {isDeleting ? "Deleting..." : "Confirm"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => setConfirmDeleteId(id)}
                              >
                                <Trash2 className="w-4 h-4 mr-1" />
                                Delete
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { isChecking } = useAuthGuard({ requireAuth: true });
  const [tab, setTab] = useState<ResourceKey>("lost");

  const handleLogout = () => {
    clearTokens();
    router.push(CONFIG.ROUTES.LOGIN);
  };

  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Verifying session...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 md:p-8 bg-background">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex justify-between items-center border-b pb-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Lost and Found</h1>
            <p className="text-sm text-muted-foreground">
              Manage lost and found items
            </p>
          </div>
          <Button type="button" variant="destructive" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </header>

        <div className="flex gap-2">
          {(Object.keys(RESOURCES) as ResourceKey[]).map((key) => (
            <Button
              key={key}
              type="button"
              variant={tab === key ? "default" : "outline"}
              onClick={() => setTab(key)}
            >
              {RESOURCES[key].title}
            </Button>
          ))}
        </div>

        {/* key resets the form and messages when switching tabs */}
        <ItemManager key={tab} resource={RESOURCES[tab]} />
      </div>
    </div>
  );
}