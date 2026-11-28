"use client";

import Link from "next/link";
import { useState, useMemo } from "react";
import {
  Layers,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  User,
  Check,
} from "lucide-react";

function PasswordHint({ met, label }: { met: boolean; label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
      <div
        style={{
          width: 16, height: 16, borderRadius: "50%",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: met ? "#eef2ff" : "#f3f4f6",
          flexShrink: 0,
          transition: "background 0.2s",
        }}
      >
        <Check style={{ width: 10, height: 10, color: met ? "#6366f1" : "#d1d5db" }} />
      </div>
      <span style={{ fontFamily: "Inter, sans-serif", fontSize: 12.5, color: met ? "#4b5563" : "#9ca3af" }}>
        {label}
      </span>
    </div>
  );
}

export default function SignUpPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const hints = useMemo(() => ({
    length: password.length >= 8,
    letterAndNumber: /[a-zA-Z]/.test(password) && /[0-9]/.test(password),
    special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
  }), [password]);

  return (
    <div
      className="min-h-screen flex items-center justify-center font-sans relative overflow-hidden"
      style={{ background: "#f8f9ff" }}
    >
      <style>{`
        @media (max-width: 520px) {
          .auth-form-panel { padding: 24px 20px !important; }
        }
        @media (max-width: 767px) {
          .auth-card { max-width: 420px !important; }
          .auth-image-panel { display: none !important; }
        }
      `}</style>
      {/* Subtle lavender blob top-right */}
      <div
        className="absolute pointer-events-none"
        style={{
          top: -80, right: -80,
          width: 360, height: 360,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(196,198,255,0.50) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />
      {/* Soft blob bottom-left */}
      <div
        className="absolute pointer-events-none"
        style={{
          bottom: -70, left: -70,
          width: 280, height: 280,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(216,180,254,0.22) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />

      {/* Centered Card */}
      <div
        className="auth-card"
        style={{
          position: "relative", zIndex: 10,
          width: "100%", maxWidth: 820,
          margin: "24px 16px",
          display: "flex",
          background: "#ffffff",
          borderRadius: 16,
          overflow: "hidden",
          boxShadow: "0 6px 32px rgba(99,102,241,0.08), 0 1px 8px rgba(0,0,0,0.04)",
        }}
      >
        <div
          className="auth-image-panel"
          aria-hidden="true"
          style={{
            width: "42%",
            flexShrink: 0,
            backgroundImage: "url('/login-illustration.png')",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="auth-form-panel" style={{ flex: 1, minWidth: 0, padding: "24px 32px" }}>
          {/* Logo + Headings */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
              <div style={{
                width: 32, height: 32,
                background: "linear-gradient(135deg, #818cf8 0%, #4f46e5 60%, #3730a3 100%)",
                borderRadius: 8,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 3px 12px rgba(79,70,229,0.4)",
              }}>
                <Layers style={{ width: 16, height: 16, color: "#fff" }} />
              </div>
              <span style={{ fontFamily: "Inter, sans-serif", fontWeight: 700, fontSize: 17, color: "#111827", letterSpacing: "-0.3px" }}>
                MyBaaS
              </span>
            </div>
            <h1 style={{
              fontFamily: "Inter, sans-serif", fontWeight: 800, fontSize: 20,
              color: "#111827", textAlign: "center", letterSpacing: "-0.4px", marginBottom: 6,
            }}>
              Create your account
            </h1>
            <p style={{ fontFamily: "Inter, sans-serif", fontSize: 13.5, color: "#6366f1", fontWeight: 500, textAlign: "center" }}>
              Start building with a powerful backend.
            </p>
          </div>

          {/* OAuth Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            <button
              id="btn-google-signup"
              style={{
                width: "100%", height: 42, borderRadius: 10,
                border: "1.5px solid #e5e7eb", background: "#fff",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
                fontFamily: "Inter, sans-serif", fontSize: 14, fontWeight: 500, color: "#111827",
                cursor: "pointer", transition: "background 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#f9fafb")}
              onMouseLeave={e => (e.currentTarget.style.background = "#fff")}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>

            <button
              id="btn-github-signup"
              style={{
                width: "100%", height: 42, borderRadius: 10,
                border: "1.5px solid #e5e7eb", background: "#fff",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
                fontFamily: "Inter, sans-serif", fontSize: 14, fontWeight: 500, color: "#111827",
                cursor: "pointer", transition: "background 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#f9fafb")}
              onMouseLeave={e => (e.currentTarget.style.background = "#fff")}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#111827">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              Continue with GitHub
            </button>
          </div>

          {/* Divider */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <div style={{ flex: 1, height: 1, background: "#f0f0f0" }} />
            <span style={{ fontFamily: "Inter, sans-serif", fontSize: 12, color: "#9ca3af" }}>or</span>
            <div style={{ flex: 1, height: 1, background: "#f0f0f0" }} />
          </div>

          {/* Form */}
          <form
            id="signup-form"
            onSubmit={(e) => e.preventDefault()}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            {/* Full name */}
            <div>
              <label htmlFor="name" style={{ display: "block", fontFamily: "Inter, sans-serif", fontSize: 13.5, fontWeight: 500, color: "#374151", marginBottom: 7 }}>
                Full name
              </label>
              <div style={{ position: "relative" }}>
                <User style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "#9ca3af", pointerEvents: "none" }} />
                <input
                  id="name"
                  type="text"
                  placeholder="John Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={{
                    width: "100%", height: 42, paddingLeft: 40, paddingRight: 14,
                    border: "1.5px solid #e5e7eb", borderRadius: 10,
                    fontFamily: "Inter, sans-serif", fontSize: 14, color: "#111827",
                    background: "#fff", outline: "none",
                    transition: "border-color 0.15s, box-shadow 0.15s",
                    boxSizing: "border-box",
                  }}
                  onFocus={e => { e.target.style.borderColor = "#6366f1"; e.target.style.boxShadow = "0 0 0 3px rgba(99,102,241,0.12)"; }}
                  onBlur={e => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" style={{ display: "block", fontFamily: "Inter, sans-serif", fontSize: 13.5, fontWeight: 500, color: "#374151", marginBottom: 7 }}>
                Email
              </label>
              <div style={{ position: "relative" }}>
                <Mail style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "#9ca3af", pointerEvents: "none" }} />
                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{
                    width: "100%", height: 42, paddingLeft: 40, paddingRight: 14,
                    border: "1.5px solid #e5e7eb", borderRadius: 10,
                    fontFamily: "Inter, sans-serif", fontSize: 14, color: "#111827",
                    background: "#fff", outline: "none",
                    transition: "border-color 0.15s, box-shadow 0.15s",
                    boxSizing: "border-box",
                  }}
                  onFocus={e => { e.target.style.borderColor = "#6366f1"; e.target.style.boxShadow = "0 0 0 3px rgba(99,102,241,0.12)"; }}
                  onBlur={e => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" style={{ display: "block", fontFamily: "Inter, sans-serif", fontSize: 13.5, fontWeight: 500, color: "#374151", marginBottom: 7 }}>
                Password
              </label>
              <div style={{ position: "relative" }}>
                <Lock style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "#9ca3af", pointerEvents: "none" }} />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{
                    width: "100%", height: 42, paddingLeft: 40, paddingRight: 46,
                    border: "1.5px solid #e5e7eb", borderRadius: 10,
                    fontFamily: "Inter, sans-serif", fontSize: 14, color: "#111827",
                    background: "#fff", outline: "none",
                    transition: "border-color 0.15s, box-shadow 0.15s",
                    boxSizing: "border-box",
                  }}
                  onFocus={e => { e.target.style.borderColor = "#6366f1"; e.target.style.boxShadow = "0 0 0 3px rgba(99,102,241,0.12)"; }}
                  onBlur={e => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                />
                <button
                  type="button"
                  id="btn-toggle-password"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: "absolute", right: 13, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#9ca3af", padding: 0, display: "flex" }}
                >
                  {showPassword ? <EyeOff style={{ width: 16, height: 16 }} /> : <Eye style={{ width: 16, height: 16 }} />}
                </button>
              </div>

              {/* Password hints — only show when user has started typing */}
              {password.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 7 }}>
                  <PasswordHint met={hints.length} label="At least 8 characters" />
                  <PasswordHint met={hints.letterAndNumber} label="Include a letter and a number" />
                  <PasswordHint met={hints.special} label="Include a special character (e.g. !@#$%)" />
                </div>
              )}
              {/* Show hints as static (unchecked) when field is empty */}
              {password.length === 0 && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 7 }}>
                  <PasswordHint met={false} label="At least 8 characters" />
                  <PasswordHint met={false} label="Include a letter and a number" />
                  <PasswordHint met={false} label="Include a special character (e.g. !@#$%)" />
                </div>
              )}
            </div>

            {/* Submit */}
            <button
              id="btn-create-account"
              type="submit"
              style={{
                width: "100%", height: 44, marginTop: 2,
                background: "linear-gradient(90deg, #5b54f0 0%, #4f46e5 100%)",
                border: "none", borderRadius: 10,
                fontFamily: "Inter, sans-serif", fontSize: 15.5, fontWeight: 600, color: "#fff",
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                boxShadow: "0 4px 18px rgba(79,70,229,0.30)",
                transition: "opacity 0.15s, box-shadow 0.15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.opacity = "0.93"; e.currentTarget.style.boxShadow = "0 6px 24px rgba(79,70,229,0.40)"; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = "1"; e.currentTarget.style.boxShadow = "0 4px 18px rgba(79,70,229,0.30)"; }}
            >
              Create account
              <ArrowRight style={{ width: 18, height: 18 }} />
            </button>
          </form>

          <p style={{ marginTop: 14, textAlign: "center", fontFamily: "Inter, sans-serif", fontSize: 13.5, color: "#9ca3af" }}>
            Already have an account?{" "}
            <Link href="/auth/sign-in" id="link-signin" style={{ fontFamily: "Inter, sans-serif", fontWeight: 600, color: "#6366f1", textDecoration: "none" }}>
              Sign in
            </Link>
          </p>

          {/* Terms */}
          <p style={{ marginTop: 14, textAlign: "center", fontFamily: "Inter, sans-serif", fontSize: 12.5, color: "#9ca3af", lineHeight: 1.6 }}>
            By creating an account, you agree to our{" "}
            <Link href="/terms" style={{ color: "#6366f1", fontWeight: 500, textDecoration: "none" }}>
              Terms of Service
            </Link>
            {" "}and{" "}
            <Link href="/privacy" style={{ color: "#6366f1", fontWeight: 500, textDecoration: "none" }}>
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
