import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import { useAuth } from "../context/auth";
import { Brand } from "../components/AppLayout";
import Icon from "../components/Icon";
import { Loading } from "../components/State";
import styles from "./Auth.module.css";

export default function Auth({ signup = false }) {
  const { user, loading, authenticate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState(location.state?.name || "");
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const destination = ["/dashboard", "/files", "/links"].includes(
    location.state?.from
  )
    ? location.state.from
    : "/dashboard";

  useEffect(() => {
    document.title =
      (signup ? "Create account" : "Sign in") + " · ZeroTrustShare";
  }, [signup]);

  async function submit(event) {
    event.preventDefault();
    setError("");

    const cleanEmail = email.trim();
    if (!isEmail(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      const response = await authenticate(signup ? "signup" : "login", {
        name,
        email: cleanEmail,
        password,
      });

      if (signup && response?.pending) {
        navigate("/verify-email", {
          replace: true,
          state: { email: response.email, name: name.trim() },
        });
        return;
      }

      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading full />;
  if (user) {
    return (
      <Navigate
        to={user.isEmailVerified ? destination : "/verify-email"}
        replace
        state={{ email: user.email }}
      />
    );
  }

  return (
    <div className={styles.page}>
      <section className={styles.story}>
        <div className={styles.storyGrid} aria-hidden="true" />
        <Brand />
        <div className={styles.storyBody}>
          <h1 className={styles.storyHeading}>
            Private storage, controlled access.
          </h1>
          <p className={styles.storyLead}>
            Every file is encrypted with AES-256-GCM before it reaches storage.
            Issue expiring, password-gated links and revoke access instantly.
          </p>

          <div className={styles.specimen} aria-hidden="true">
            <div className={styles.specimenHeader}>
              <div className={styles.specimenTitle}>
                <span className="file-type file-type--pdf">PDF</span>
                <span>q4-board-memo.pdf</span>
              </div>
              <span className="badge badge--active">
                <span className="status-dot status-dot--positive" />
                Active
              </span>
            </div>
            <div className={styles.specimenRows}>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Encryption</span>
                <span className={styles.specimenVal}>AES-256-GCM</span>
              </div>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Expiration</span>
                <span className={styles.specimenVal}>24 hours</span>
              </div>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Access mode</span>
                <span className={styles.specimenVal}>Preview only</span>
              </div>
              <div className={styles.specimenRow}>
                <span className={styles.specimenKey}>Password gate</span>
                <span className={styles.specimenVal}>Required</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.storyMeta}>
          <div className={styles.storyMetaItem}>
            <strong>AES-256-GCM</strong>
            <span>Encrypted at rest</span>
          </div>
          <div className={styles.storyMetaItem}>
            <strong>Expiring links</strong>
            <span>1h · 24h · 7d · 30d</span>
          </div>
          <div className={styles.storyMetaItem}>
            <strong>Revocable</strong>
            <span>Cut access anytime</span>
          </div>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelTop}>
          <div className={styles.mobileBrand}>
            <Brand />
          </div>
          <div className={styles.switchText}>
            <span>
              {signup
                ? "Already have an account?"
                : "New to ZeroTrustShare?"}
            </span>
            <Link
              className={"btn btn--secondary " + styles.switchBtn}
              to={signup ? "/login" : "/signup"}
              state={location.state}
            >
              {signup ? "Sign in" : "Create an account"}
              <Icon name="arrow" size={14} />
            </Link>
          </div>
        </div>

        <div
          className={styles.formWrap + " page-transition"}
          key={signup ? "signup" : "login"}
        >
          <h2>{signup ? "Create your account" : "Sign in"}</h2>
          <p className={styles.formSubtitle}>
            {signup
              ? "Verify your email to start storing and sharing encrypted files."
              : "Access your private vault and manage active share links."}
          </p>

          <form className="form-stack" onSubmit={submit}>
            {signup && (
              <label className="field">
                <span>Your name</span>
                <input
                  className="text-input"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                  placeholder="Enter your name"
                />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input
                className="text-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <span className={styles.passwordWrap}>
                <input
                  className="text-input"
                  type={visible ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={signup ? 8 : undefined}
                  maxLength={72}
                  placeholder={
                    signup ? "At least 8 characters" : "Enter your password"
                  }
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Hide password" : "Show password"}
                  title={visible ? "Hide password" : "Show password"}
                  aria-pressed={visible}
                >
                  <Icon name="eye" size={16} />
                </button>
              </span>
            </label>

            {error && (
              <div className="field-error" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            )}

            <button
              className="btn btn--primary btn--full btn--large"
              disabled={busy}
            >
              {busy ? (
                <>
                  <span className="spinner spinner--small" />
                  {signup ? "Sending code…" : "Signing in…"}
                </>
              ) : (
                <>
                  {signup ? "Create your account" : "Sign in to your vault"}
                  <Icon name="arrow" size={15} />
                </>
              )}
            </button>
          </form>

          <div className={styles.assurance}>
            <Icon name="lock" size={14} />
            <span>HttpOnly cookie session · Strict origin check</span>
          </div>
        </div>

        <div className={styles.panelFooter}>
          <span>ZeroTrustShare</span>
          <span>AES-256-GCM</span>
        </div>
      </section>
    </div>
  );
}
