"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Outfit } from "next/font/google";
import {
  Backpack,
  Check,
  Eye,
  EyeOff,
  Glasses,
  Headphones,
  KeyRound,
  Lock,
  Smartphone,
  Umbrella,
  User,
  Wallet,
  Watch,
} from "lucide-react";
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

// Small item tags hanging on either side of the logo
function HangingTags() {
  const tags = [
    { Icon: Umbrella, color: "bg-[#FF8A5B] text-[#3B1204]", string: "h-20", spot: "left-5 hidden lg:flex" },
    { Icon: KeyRound, color: "bg-[#FFC94D] text-[#3D2A00]", string: "h-[22rem]", spot: "left-24 hidden xl:flex" },
    { Icon: Headphones, color: "bg-[#99F6E4] text-[#042F2E]", string: "h-[17rem]", spot: "right-24 hidden xl:flex" },
    { Icon: Wallet, color: "bg-[#C4B5FD] text-[#2E1065]", string: "h-32", spot: "right-5 hidden lg:flex" },
  ];
  return (
    <div aria-hidden="true">
      <style>{`@keyframes tag-swing{0%{transform:rotate(7deg)}30%{transform:rotate(-5deg)}55%{transform:rotate(3deg)}80%{transform:rotate(-1deg)}100%{transform:rotate(0)}}`}</style>
      {tags.map(({ Icon, color, string, spot }) => (
        <div
          key={spot}
          className={`pointer-events-none absolute top-0 origin-top flex-col items-center motion-safe:[animation:tag-swing_2.8s_ease-in-out] ${spot}`}
        >
          <span className={`w-px bg-white/40 ${string}`} />
          <span
            className={`flex h-20 w-14 flex-col items-center justify-between py-3 [clip-path:polygon(50%_0,100%_18%,100%_100%,0_100%,0_18%)] ${color}`}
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

// The logo: the claim tag from the app icon, with the name written on it
function LogoTag() {
  return (
    <div className="relative origin-top motion-safe:[animation:tag-swing_2.4s_ease-in-out]">
      {/* soft glow behind the tag */}
      <span aria-hidden="true" className="absolute -inset-10 rounded-full bg-[#5EEAD4]/25 blur-3xl" />
      {/* coral string running up to the top of the panel */}
      <span aria-hidden="true" className="absolute bottom-[calc(100%-3rem)] left-1/2 z-10 h-[100vh] w-1.5 -translate-x-1/2 rounded-full bg-[#FF8A5B]" />

      <div className="relative drop-shadow-2xl">
        <div className="relative flex h-80 w-60 flex-col items-center bg-gradient-to-b from-[#8CF5E4] to-[#3FD5C1] pb-7 text-[#1F2A33] [clip-path:polygon(50%_0,100%_18%,100%_100%,0_100%,0_18%)] md:h-[27rem] md:w-80">
          {/* stitched edge */}
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            <path d="M50 3 L95.5 19.5 V97 H4.5 V19.5 Z" fill="none" stroke="#1F2A33" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="7 6" vectorEffect="non-scaling-stroke" />
          </svg>

          {/* metal eyelet */}
          <span aria-hidden="true" className="mt-8 h-9 w-9 shrink-0 rounded-full border-[6px] border-white bg-[#2B3038] md:mt-10" />

          <h1 className={`${display.className} my-auto text-center text-6xl font-extrabold leading-none tracking-tight md:text-8xl`}>
            Lost
            <span className="my-1 flex items-center justify-center gap-3 text-2xl font-semibold tracking-normal md:text-3xl">
              <span aria-hidden="true" className="h-0.5 w-8 bg-current opacity-40" />
              and
              <span aria-hidden="true" className="h-0.5 w-8 bg-current opacity-40" />
            </span>
            Found
          </h1>

          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1F2A33] text-[#8CF5E4] md:h-16 md:w-16">
            <Check strokeWidth={4} className="h-7 w-7 md:h-9 md:w-9" />
          </span>
        </div>
      </div>
    </div>
  );
}

// Soft color washes and faint lost belongings behind the form
function FormBackdrop() {
  const items = [
    { Icon: Glasses, spot: "left-[8%] top-[12%] -rotate-12" },
    { Icon: Umbrella, spot: "right-[9%] top-[9%] rotate-12" },
    { Icon: Watch, spot: "left-[5%] top-[46%] rotate-6" },
    { Icon: Backpack, spot: "right-[6%] top-[42%] -rotate-6" },
    { Icon: KeyRound, spot: "left-[11%] bottom-[9%] rotate-12" },
    { Icon: Smartphone, spot: "right-[11%] bottom-[11%] -rotate-12" },
  ];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#5EEAD4]/35 blur-3xl" />
      <span className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#FF8A5B]/25 blur-3xl" />
      <span className="absolute -bottom-10 right-1/4 h-56 w-56 rounded-full bg-[#FFC94D]/25 blur-3xl" />
      {items.map(({ Icon, spot }) => (
        <Icon
          key={spot}
          strokeWidth={1.5}
          className={`absolute hidden h-14 w-14 text-[#0F766E] opacity-20 dark:text-[#5EEAD4] sm:block ${spot}`}
        />
      ))}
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
      <div className="relative flex flex-col overflow-hidden bg-gradient-to-br from-[#2B3038] via-[#2F4A52] to-[#0F766E] px-6 py-8 text-white md:px-12">
        <div aria-hidden="true" className="absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full border-[56px] border-white/5" />
        <HangingTags />

        <div className="relative flex flex-1 items-center justify-center pb-2 pt-10 md:py-10">
          <LogoTag />
        </div>
      </div>

      {loading && <LoadingOverlay label="Logging you in..." />}

      <main className="relative flex items-start justify-center overflow-hidden bg-[radial-gradient(#C3C8CF_1.5px,transparent_1.5px)] p-4 pb-10 pt-16 [background-size:22px_22px] dark:bg-[radial-gradient(#33373F_1.5px,transparent_1.5px)] md:items-center md:p-10">
        <FormBackdrop />

        <div className="relative w-full max-w-sm rounded-[2rem] border border-zinc-200 bg-white px-6 pb-8 pt-16 shadow-2xl shadow-teal-900/15 dark:border-zinc-800 dark:bg-[#212429] sm:px-9">
          {/* the form is a tag too: string, eyelet and stitched edge */}
          <span aria-hidden="true" className="absolute bottom-[calc(100%-2rem)] left-1/2 z-10 h-[100vh] w-1.5 -translate-x-1/2 rounded-full bg-[#FF8A5B]" />
          <span aria-hidden="true" className="absolute left-1/2 top-4 h-8 w-8 -translate-x-1/2 rounded-full border-[6px] border-[#0F766E] bg-[#EDEEF0] dark:bg-[#17191D]" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-2.5 rounded-[1.5rem] border-2 border-dashed border-teal-700/20 dark:border-teal-300/20" />

          <h2 className={`${display.className} relative text-center text-3xl font-semibold`}>Log in</h2>
          <p className="relative mt-1 text-center text-sm text-zinc-600 dark:text-zinc-400">Enter your username and password to continue.</p>

          <form onSubmit={handleLogin} autoComplete="off" className="relative mt-6 space-y-5">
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
              <div className="relative">
                <User aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <Input
                id="username"
                type="text"
                autoComplete="off"
                className={`${inputClass} pl-9`}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className={`${inputClass} pl-9 pr-11 [&::-ms-clear]:hidden [&::-ms-reveal]:hidden`}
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

          <p className="relative mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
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