import { useState } from "react";
import { Link } from "react-router-dom";
import { createShareLink } from "../api/client";
import { useVault } from "../context/vault";
import { useToast } from "./toast";
import Modal from "./Modal";
import Icon from "./Icon";
import { formatDate } from "../utils/format";
import styles from "./ShareModal.module.css";

const EXPIRIES = [
  { label: "1 hour", hours: 1 },
  { label: "24 hours", hours: 24 },
  { label: "7 days", hours: 168 },
  { label: "30 days", hours: 720 },
];

export default function ShareModal({ file, onClose }) {
  const { setLinks } = useVault();
  const notify = useToast();
  const [hours, setHours] = useState(24);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [password, setPassword] = useState("");
  const [allowDownload, setAllowDownload] = useState(true);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(null);
  const [error, setError] = useState("");

  const previewable = ["application/pdf", "text/plain"].includes(file.mimeType);
  const url = link ? window.location.origin + "/share/" + link.token : "";

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const cleanRecipient = recipientEmail.trim();
    try {
      const result = await createShareLink({
        fileId: file._id,
        expiresAt: new Date(Date.now() + hours * 3600000).toISOString(),
        recipientEmail: cleanRecipient || undefined,
        password: password || undefined,
        allowDownload,
      });
      setLink(result);
      setLinks((current) => [{ ...result, file }, ...current]);

      if (cleanRecipient) {
        if (result.emailSent) {
          notify(`Link created and emailed to ${cleanRecipient}.`, {
            variant: "success",
          });
        } else {
          notify("Link created, but the email could not be sent.", {
            variant: "danger",
          });
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied.", { variant: "success" });
    } catch {
      notify("Select the link and copy it manually.", { variant: "danger" });
    }
  }

  return (
    <Modal
      title={link ? "Share link created" : "Create share link"}
      description={file.originalName}
      onClose={onClose}
      busy={busy}
    >
      {!link ? (
        <form className="form-stack" onSubmit={create}>
          <fieldset className="field">
            <legend>Link expires in</legend>
            <div className={styles.segmented}>
              {EXPIRIES.map((option) => (
                <button
                  type="button"
                  key={option.hours}
                  className={hours === option.hours ? styles.active : ""}
                  aria-pressed={hours === option.hours}
                  onClick={() => setHours(option.hours)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="field">
            <span>
              Recipient email <small>optional</small>
            </span>
            <input
              type="email"
              className="text-input"
              autoComplete="email"
              placeholder="colleague@example.com"
              value={recipientEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              maxLength={254}
            />
          </label>

          <label className="field">
            <span>
              Password <small>optional</small>
            </span>
            <input
              type="password"
              className="text-input"
              autoComplete="new-password"
              placeholder="Minimum 4 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={password ? 4 : undefined}
              maxLength={72}
            />
          </label>

          {recipientEmail.trim() && password && (
            <p className="helper-text">
              The password will not be included in the email—share it separately.
            </p>
          )}

          <label className={styles.toggleField}>
            <span className={styles.toggleCopy}>
              <strong>Allow downloads</strong>
              <small>
                {previewable
                  ? "Turn off for preview-only access"
                  : "Required for Word documents"}
              </small>
            </span>
            <input
              type="checkbox"
              checked={allowDownload}
              disabled={!previewable}
              onChange={(event) => setAllowDownload(event.target.checked)}
            />
            <span className={styles.toggleTrack} aria-hidden="true" />
          </label>

          {!allowDownload && (
            <p className="helper-text">
              Preview-only hides the download action. Recipients can still
              capture or save content they can view.
            </p>
          )}

          {error && (
            <p className="field-error" role="alert">
              <Icon name="alert" size={16} />
              <span>{error}</span>
            </p>
          )}

          <button className="btn btn--primary btn--full btn--large" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner spinner--small" />
                Creating link…
              </>
            ) : (
              <>
                Create share link
                <Icon name="link" size={15} />
              </>
            )}
          </button>
        </form>
      ) : (
        <div className={styles.result}>
          <div className={styles.resultHeader}>
            <Icon name="check" size={16} />
            <span>Link ready to share</span>
          </div>
          <p className={styles.resultSummary}>
            Only people with this link
            {link.isPasswordProtected ? " and its password" : ""} can access the
            file.
            {link.recipientEmail && link.emailSent && (
              <>
                {" "}
                We emailed the link to <strong>{link.recipientEmail}</strong>.
              </>
            )}
          </p>

          <label className="field">
            <span>Share link</span>
            <div className={styles.copyRow}>
              <input
                className="text-input"
                aria-label="Share link"
                readOnly
                value={url}
                onFocus={(event) => event.target.select()}
              />
              <button type="button" className="btn btn--primary" onClick={copy}>
                <Icon name="copy" size={15} />
                Copy
              </button>
            </div>
          </label>

          <div className={styles.detailList}>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Expires</span>
              <span className={styles.detailValue}>
                {formatDate(link.expiresAt)}
              </span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Protection</span>
              <span className={styles.detailValue}>
                {link.isPasswordProtected
                  ? "Password protected"
                  : "Link access"}
              </span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Mode</span>
              <span className={styles.detailValue}>
                {link.allowDownload ? "Download & preview" : "Preview only"}
              </span>
            </div>
          </div>

          <Link className="text-link" to="/links" onClick={onClose}>
            Manage or revoke this link
            <Icon name="arrow" size={14} />
          </Link>

          <button className="btn btn--secondary btn--full" onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </Modal>
  );
}
