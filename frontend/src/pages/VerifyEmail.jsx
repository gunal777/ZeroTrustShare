import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import * as api from "../api/client";
import { useAuth } from "../context/auth";
import { Brand } from "../components/AppLayout";
import Icon from "../components/Icon";
import { Loading } from "../components/State";

const OTP_TTL_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SECONDS = 60;

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function VerifyEmail() {
  const { user, loading, verifyEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const initialEmail = location.state?.email || user?.email || "";
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expiresIn, setExpiresIn] = useState(OTP_TTL_SECONDS);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    document.title = "Verify email · ZeroTrust";
  }, []);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user, email]);

  useEffect(() => {
    const id = setInterval(() => {
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  if (loading) return <Loading full />;
  if (user?.isEmailVerified) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    const cleanEmail = email.trim();
    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);

    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setBusy(true);
    try {
      await verifyEmail({ email: cleanEmail, otp: cleanOtp });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setError("");
    setNotice("");

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your email address first.");
      return;
    }

    setResending(true);
    try {
      const data = await api.resendOtp({ email: cleanEmail });
      setNotice(data.message || "A new verification code has been sent.");
      setOtp("");
      setExpiresIn(OTP_TTL_SECONDS);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-story">
        <Brand light />
        <div className="auth-story-content">
          <span className="eyebrow eyebrow--mint">
            <span className="status-dot" />
            VERIFY YOUR IDENTITY
          </span>
          <h1>
            One quick check.
            <br />
            <span>Then your vault is yours.</span>
          </h1>
          <p>
            We sent a 6-digit verification code to confirm you own this email
            address before creating your account and unlocking uploads.
          </p>
        </div>
        <p className="auth-story-footer">Your files. Your control. Always.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <Brand />
        </div>

        <div className="auth-switch">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() =>
              navigate("/signup", {
                state: { email, name: location.state?.name || "" },
              })
            }
          >
            Edit email
          </button>
          <span style={{ opacity: 0.4, margin: "0 6px" }}>|</span>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => navigate("/login")}
          >
            Back to sign in
          </button>
        </div>

        <div className="auth-form-wrap page-transition">
          <div className="auth-heading-icon">
            <Icon name="shield" size={25} />
          </div>
          <span className="eyebrow">EMAIL VERIFICATION</span>
          <h2>Check your inbox.</h2>
          <p>
            Enter the 6-digit code sent to{" "}
            <strong>{email || "your email"}</strong>.{" "}
            {expiresIn > 0 ? (
              <>
                Expires in <strong>{formatTimer(expiresIn)}</strong>.
              </>
            ) : (
              <strong>This code has expired. Request a new one below.</strong>
            )}
          </p>

          <form className="form-stack" onSubmit={submit}>
            {!initialEmail && (
              <label className="field">
                <span>Email address</span>
                <input
                  className="text-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                />
              </label>
            )}

            <label className="field">
              <span>6-digit verification code</span>
              <input
                className="text-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="123456"
                style={{
                  letterSpacing: "0.35em",
                  fontSize: "1.25rem",
                  textAlign: "center",
                  fontWeight: 600,
                }}
                required
              />
            </label>

            {error && (
              <div className="field-error" role="alert">
                <Icon name="alert" size={17} />
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: "rgba(16, 185, 129, 0.12)",
                  color: "#065f46",
                  fontSize: "0.9rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <Icon name="check" size={16} />
                {notice}
              </div>
            )}

            <button
              className="btn btn--primary btn--full btn--large"
              disabled={busy || otp.length !== 6}
            >
              {busy ? (
                <>
                  <span className="spinner spinner--small" />
                  Verifying…
                </>
              ) : (
                <>
                  Verify email
                  <Icon name="arrow" size={18} />
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
            >
              {resending
                ? "Sending new code…"
                : cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : "Resend verification code"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}