"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { user, loading, updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setErrorMsg("The two passwords do not match.");
      return;
    }
    setSaving(true);
    const { error } = await updatePassword(password);
    setSaving(false);
    if (error) {
      setErrorMsg(error);
    } else {
      setDone(true);
    }
  };

  const card = "bg-white border border-slate-200 shadow-xl rounded-2xl p-8 max-w-md w-full";

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="w-10 h-10 border-2 border-clay-200 border-t-clay-700 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className={`${card} text-center`}>
          <div className="w-12 h-12 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Reset link expired</h1>
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Open the newest reset email on this phone, or ask for a new one.
          </p>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center w-full bg-clay-700 hover:bg-clay-800 text-white font-semibold py-3 px-4 rounded-xl"
          >
            Send a new reset email
          </Link>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className={`${card} text-center`}>
          <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Password changed</h1>
          <p className="text-sm text-slate-600 mb-6">Use it next time you sign in with a password.</p>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="w-full min-h-11 bg-clay-700 hover:bg-clay-800 text-white font-semibold py-3 px-4 rounded-xl"
          >
            Go to Trade Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className={card}>
        <h1 className="text-xl font-bold text-slate-900 mb-1">Choose a new password</h1>
        <p className="text-sm text-slate-600 mb-6">
          For <span className="font-semibold text-slate-900">{user.email}</span>
        </p>

        {errorMsg && (
          <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {[
            { id: "new-password", label: "New password", value: password, set: setPassword },
            { id: "confirm-password", label: "Type it again", value: confirm, set: setConfirm },
          ].map((f) => (
            <div key={f.id}>
              <label htmlFor={f.id} className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                {f.label}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id={f.id}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  className="block w-full min-h-11 pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-clay-700 focus:border-transparent"
                />
              </div>
            </div>
          ))}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-11 py-3 px-4 rounded-xl text-sm font-bold text-white bg-clay-700 hover:bg-clay-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save new password"}
          </button>
        </form>
      </div>
    </div>
  );
}
