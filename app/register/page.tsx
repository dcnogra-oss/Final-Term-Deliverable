"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Outfit } from "next/font/google";
import { Headphones, KeyRound, Umbrella, Wallet } from "lucide-react";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { apiClient } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const display = Outfit({ subsets: ["latin"], weight: ["600", "800"] });

const FIELDS = [
  { id: "username", label: "Username", type: "text", autoComplete: "username" },
  { id: "password", label: "Password", type: "password", autoComplete: "new-password" },
  { id: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password" },
] as const;

type FieldName = (typeof FIELDS)[number]["id"];

const EMPTY_FORM: Record<FieldName, string> = {
  username: "",
  password: "",
  confirmPassword: "",
};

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

export default function RegisterPage() {
  const router = useRouter();
  const { isChecking } = useAuthGuard({ requireAuth: false });
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Empty the form and stop the spinner whenever this page is left
  useLayoutEffect(() => {
    return () => {
      setForm(EMPTY_FORM);
      setError("");
      setLoading(false);
    };
  }, []);

  if (isChecking) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await apiClient("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: form.username.trim(),
          password: form.password,
        }),
      });

      setForm(EMPTY_FORM);
      router.push(CONFIG.ROUTES.LOGIN);
      // The spinner stays until the login page opens; this is only a fallback
      setTimeout(() => setLoading(false), 10_000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Registration failed. Please try again."
      );
      setLoading(false);
    }
  };

  const inputClass = "h-11 bg-white dark:bg-[#17191D]";

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] bg-[#EDEEF0] text-[#24272C] dark:bg-[#17191D] dark:text-zinc-100 md:grid-cols-2 md:grid-rows-1">
      <div className="relative flex items-center overflow-hidden bg-gradient-to-br from-[#2B3038] via-[#2F4A52] to-[#0F766E] px-6 py-10 text-white md:justify-end md:px-14">
        <div className="mx-auto w-full max-w-sm md:mx-0">
          <HangingTags className="mb-6 flex md:absolute md:left-1/2 md:top-0 md:-translate-x-1/2" />
          <h1 className={`${display.className} text-4xl font-extrabold tracking-tight md:text-6xl`}>
            Lost and Found
          </h1>
          <p className="mt-3 text-zinc-200 md:text-lg">
            Create an account to report lost items, post found items, and help return them to their owners.
          </p>
        </div>
      </div>

      {loading && <LoadingOverlay label="Creating your account..." />}

      <main className="flex items-start justify-center bg-[radial-gradient(#C3C8CF_1.5px,transparent_1.5px)] p-4 py-8 [background-size:22px_22px] dark:bg-[radial-gradient(#33373F_1.5px,transparent_1.5px)] md:items-center md:p-10">
        <div className="w-full max-w-sm rounded-2xl border border-t-[6px] border-zinc-200 border-t-[#0F766E] bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#212429] sm:p-8">
          <h2 className={`${display.className} text-2xl font-semibold`}>Create account</h2>

          <form onSubmit={handleRegister} className="mt-6 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            {FIELDS.map((field) => (
              <div key={field.id} className="space-y-2">
                <Label htmlFor={field.id}>{field.label}</Label>
                <Input
                  id={field.id}
                  name={field.id}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  minLength={field.type === "password" ? 8 : undefined}
                  className={inputClass}
                  value={form[field.id]}
                  onChange={handleChange}
                  required
                />
                {field.id === "password" && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Use at least 8 characters.
                  </p>
                )}
              </div>
            ))}

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full disabled:opacity-80 bg-[#0F766E] font-semibold text-white hover:bg-[#115E59] dark:bg-[#2DD4BF] dark:text-[#042F2E] dark:hover:bg-[#5EEAD4]"
            >
              {loading ? "Creating account..." : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            Already have an account?{" "}
            <Link href={CONFIG.ROUTES.LOGIN} className="font-semibold text-[#0F766E] underline dark:text-[#5EEAD4]">
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}