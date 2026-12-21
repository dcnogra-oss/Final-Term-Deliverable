"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthGuard } from "@/frontend/hooks/useAuthGuard";
import { apiClient } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const FIELDS = [
  { id: "fullName", label: "Full name", type: "text", autoComplete: "name" },
  { id: "username", label: "Username", type: "text", autoComplete: "username" },
  { id: "email", label: "Email", type: "email", autoComplete: "email" },
  { id: "contactNumber", label: "Contact number", type: "tel", autoComplete: "tel" },
  { id: "password", label: "Password", type: "password", autoComplete: "new-password" },
  { id: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password" },
] as const;

type FieldName = (typeof FIELDS)[number]["id"];

const EMPTY_FORM: Record<FieldName, string> = {
  fullName: "",
  username: "",
  email: "",
  contactNumber: "",
  password: "",
  confirmPassword: "",
};

export default function RegisterPage() {
  const router = useRouter();
  const { isChecking } = useAuthGuard({ requireAuth: false });
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          email: form.email.trim(),
          contactNumber: form.contactNumber.trim(),
          password: form.password,
        }),
      });

      router.push(CONFIG.ROUTES.LOGIN);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Join Lost &amp; Found</CardTitle>
          <CardDescription>
            Create an account to report lost items, post found items, and help
            return them to their owners.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleRegister}>
          <CardContent className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 text-sm text-red-500 bg-red-50 dark:bg-red-950/50 rounded-md border border-red-200 dark:border-red-900"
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
                  value={form[field.id]}
                  onChange={handleChange}
                  required
                />
              </div>
            ))}
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating account..." : "Create Account"}
            </Button>
            <p className="text-sm text-center text-muted-foreground">
              Already have an account?{" "}
              <Link href={CONFIG.ROUTES.LOGIN} className="text-primary underline">
                Login
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}