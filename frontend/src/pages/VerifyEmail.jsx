import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import * as api from "../api/client";
import { useAuth } from "../context/auth";
import { Brand } from "../components/AppLayout";
import Icon from "../components/Icon";
import { Loading } from "../components/State";
import styles from "./Auth.module.css";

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
    <div className={styles.page}>
      <section className={styles.story}>
        <div className={styles.storyGrid} aria-hidden="true" />
        <Brand />
        <div className={styles.storyBody}>
          <h1 className={styles.storyHeading}>Confirm your email address.</h1>
          <p className={styles.storyLead}>
            A single-use 6-digit code verifies ownership before your vault is
            created and file uploads are enabled.
          </p>

          <div className={styles.specimen} aria-hidden="true">
            <div className={styles.specimenHeader}>
              <div className={styles.specimenTitle}>
                <Icon name="shield" size={14} />
                <span>verification-record</span>
              </div>
              <span
                className={
                  "badge " + (expiresIn > 0 ? "badge--active" : "badge--expired")
                }
              >
                <span
                  className={
                    "status-dot " +
                    (expiresIn > 0
                      ? "status-dot--positive"
                      : "status-dot--expired")
                  }
                />
                {expiresIn > 0 ? "Pending" : "Expired"}
              </span>
            </div>
            <div className={styles.specimenRows}>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Recipient</span>
                <span className={styles.specimenVal}>
                  {email || "Not specified"}
                </span>
              </div>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Code length</span>
                <span className={styles.specimenVal}>6 digits</span>
              </div>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Time remaining</span>
                <span className={styles.specimenVal}>
                  {expiresIn > 0 ? formatTimer(expiresIn) : "0:00"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.storyMeta}>
          <div className={styles.storyMetaItem}>
            <strong>5 min TTL</strong>
            <span>Single-use OTP</span>
          </div>
          <div className={styles.storyMetaItem}>
            <strong>Verified only</strong>
            <span>Guards uploads & links</span>
          </div>
          <div className={styles.storyMetaItem}>
            <strong>60s resend</strong>
            <span>Rate-limited delivery</span>
          </div>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelTop}>
          <div className={styles.mobileBrand}>
            <Brand />
          </div>
          <div className={styles.switchText}>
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
            <span className={styles.switchDivider} aria-hidden="true">
              |
            </span>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => navigate("/login")}
            >
              Back to sign in
            </button>
          </div>
        </div>

        <div className={styles.formWrap + " page-transition"}>
          <h2>Check your inbox</h2>
          <p className={styles.formSubtitle}>
            Enter the 6-digit code sent to{" "}
            <strong>{email || "your email"}</strong>.{" "}
            {expiresIn > 0 ? (
              <>
                Expires in{" "}
                <strong className="mono">{formatTimer(expiresIn)}</strong>.
              </>
            ) : (
              <strong>Code expired. Request a new one below.</strong>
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
                className={"text-input " + styles.otpInput}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                required
              />
            </label>

            {error && (
              <div className="field-error" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="field-notice" role="status">
                <Icon name="check" size={16} />
                <span>{notice}</span>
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
                  <Icon name="arrow" size={15} />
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

        <div className={styles.panelFooter}>
          <span>ZeroTrust Vault</span>
          <span>Email verification</span>
        </div>
      </section>
    </div>
  );
}
