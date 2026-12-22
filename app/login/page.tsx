"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Outfit } from "next/font/google";
import { Eye, EyeOff, Headphones, KeyRound, Umbrella, Wallet } from "lucide-react";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { apiClient } from "@/lib/api";
import { setTokens } from "@/lib/auth";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const display = Outfit({ subsets: ["latin"], weight: ["600", "800"] });

// Stop waiting if the server never answers
const LOGIN_TIMEOUT_MS = 90_000;

interface LoginResponse {
  accessToken: string;
  refreshToken?: string;
}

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

export default function LoginPage() {
  const router = useRouter();
  const { isChecking } = useAuthGuard({ requireAuth: false });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Empty the form whenever this page is left, so nothing is there after logout
  useLayoutEffect(() => {
    return () => {
      setUsername("");
      setPassword("");
      setShowPassword(false);
      setError("");
      setLoading(false);
    };
  }, []);

  // Show something on reload instead of a blank page
  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EDEEF0] text-sm text-zinc-600 dark:bg-[#17191D] dark:text-zinc-400">
        Checking your session...
      </div>
    );
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setShowPassword(false);
    setLoading(true);

    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("The server took too long to respond. Please try again.")),
          LOGIN_TIMEOUT_MS
        );
      });

      const data = await Promise.race([
        apiClient<LoginResponse>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ username: username.trim(), password }),
        }),
        timeout,
      ]);

      setTokens(data.accessToken, data.refreshToken);
      setUsername("");
      setPassword("");
      router.push(CONFIG.ROUTES.DASHBOARD);
      // The spinner stays until the dashboard opens; this is only a fallback
      setTimeout(() => setLoading(false), 10_000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Please try again.");
      setLoading(false);
    } finally {
      clearTimeout(timer);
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
            Report a lost item, post a found one, or claim what&apos;s yours.
          </p>
        </div>
      </div>

      {loading && <LoadingOverlay label="Logging you in..." />}

      <main className="flex items-start justify-center bg-[radial-gradient(#C3C8CF_1.5px,transparent_1.5px)] p-4 py-8 [background-size:22px_22px] dark:bg-[radial-gradient(#33373F_1.5px,transparent_1.5px)] md:items-center md:p-10">
        <div className="w-full max-w-sm rounded-2xl border border-t-[6px] border-zinc-200 border-t-[#0F766E] bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#212429] sm:p-8">
          <h2 className={`${display.className} text-2xl font-semibold`}>Log in</h2>

          <form onSubmit={handleLogin} autoComplete="off" className="mt-6 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                type="text"
                autoComplete="off"
                className={inputClass}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className={`${inputClass} pr-11 [&::-ms-clear]:hidden [&::-ms-reveal]:hidden`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 z-10 flex cursor-pointer items-center rounded-md px-3 text-zinc-500 focus-visible:outline-2 focus-visible:outline-[#0D9488] dark:text-zinc-400"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full disabled:opacity-80 bg-[#0F766E] font-semibold text-white hover:bg-[#115E59] dark:bg-[#2DD4BF] dark:text-[#042F2E] dark:hover:bg-[#5EEAD4]"
            >
              {loading ? "Logging in..." : "Log in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            New here?{" "}
            <Link href={CONFIG.ROUTES.REGISTER} className="font-semibold text-[#0F766E] underline dark:text-[#5EEAD4]">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}