import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getShareInfo,
  previewShareLink,
  unlockShareLink,
  triggerBlobDownload,
} from "../api/client";
import { Brand } from "../components/AppLayout";
import { formatBytes, formatDate, extFromName } from "../utils/format";
import { Empty, Loading } from "../components/State";
import Icon from "../components/Icon";
import styles from "./SharedAccess.module.css";

const PdfPreview = lazy(() => import("../components/PdfPreview"));

export default function SharedAccess() {
  const { token } = useParams();
  return <SharedFile key={token} token={token} />;
}

function SharedFile({ token }) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const [preview, setPreview] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    document.title = "Secure file access · ZeroTrustShare";
    getShareInfo(token)
      .then((result) => {
        if (live) {
          setData(result);
          setStatus("ready");
        }
      })
      .catch((err) => {
        if (live) {
          setStatus(
            err.status === 410
              ? "gone"
              : err.status === 404
                ? "missing"
                : "error"
          );
          setError(err.message);
        }
      });
    return () => {
      live = false;
    };
  }, [token, retry]);

  async function access(kind) {
    setBusy(kind);
    setError("");
    try {
      const result = await (
        kind === "preview" ? previewShareLink : unlockShareLink
      )(token, password);
      if (kind === "preview") {
        setPreview(
          data.file.mimeType === "text/plain"
            ? { text: await result.blob.text() }
            : { blob: result.blob }
        );
      } else {
        triggerBlobDownload(result.blob, result.filename || data.file.name);
        setDownloaded(true);
      }
    } catch (err) {
      setError(err.message);
      if ([404, 410].includes(err.status)) {
        setStatus("gone");
        setPreview(null);
      }
    } finally {
      setBusy("");
    }
  }

  const ext = data ? extFromName(data.file.name) : "";
  const extClass = ext.toLowerCase();

  return (
    <div className="public-shell">
      <header className="public-shell-header">
        <Brand />
        <Link className="btn btn--secondary btn--small" to="/">
          My workspace
          <Icon name="arrow" size={14} />
        </Link>
      </header>

      <main
        className={
          styles.layout +
          (status !== "ready"
            ? " " + styles.layoutState
            : preview
              ? " " + styles.layoutPreview
              : "")
        }
      >
        {status === "loading" ? (
          <div className={styles.dossierSingle}>
            <Loading />
          </div>
        ) : status !== "ready" ? (
          <div className={styles.dossierSingle + " page-transition"}>
            <Empty
              icon="lock"
              title={
                status === "gone"
                  ? "This link has closed."
                  : status === "missing"
                    ? "Link not found."
                    : "Unable to check this link."
              }
              message={
                status === "gone"
                  ? "The owner revoked access, or the link expired. Ask them for a new link."
                  : status === "missing"
                    ? "Check the address or ask the sender for a new link."
                    : error
              }
              action={
                status === "error" && (
                  <button
                    className="btn btn--secondary"
                    onClick={() => setRetry((value) => value + 1)}
                  >
                    Try again
                  </button>
                )
              }
            />
          </div>
        ) : (
          <section
            className={
              styles.dossier +
              (preview ? " " + styles.dossierPreview : "") +
              " page-transition"
            }
          >
            <div className={styles.infoPane}>
              <div>
                <div className={styles.infoTop}>
                  <span className="badge badge--active">
                    <span
                      className="status-dot status-dot--positive"
                      aria-hidden="true"
                    />
                    Shared file
                  </span>
                  <Icon
                    name={data.passwordRequired ? "lock" : "shield"}
                    size={16}
                  />
                </div>

                <div className={styles.fileHeading}>
                  <span className={"file-type file-type--" + extClass}>
                    {ext}
                  </span>
                  <div>
                    <h1>{data.file.name}</h1>
                    <small>{formatBytes(data.file.size)}</small>
                  </div>
                </div>
              </div>

              <div className={styles.metaList}>
                <div className={styles.metaRow}>
                  <span className={styles.metaKey}>Expires</span>
                  <span className={styles.metaVal}>
                    {formatDate(data.expiresAt)}
                  </span>
                </div>
                <div className={styles.metaRow}>
                  <span className={styles.metaKey}>Mode</span>
                  <span className={styles.metaVal}>
                    {data.allowDownload ? "Download & preview" : "Preview only"}
                  </span>
                </div>
                <div className={styles.metaRow}>
                  <span className={styles.metaKey}>Protection</span>
                  <span className={styles.metaVal}>
                    {data.passwordRequired
                      ? "Password required"
                      : "Link access"}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.actionPane}>
              <h2 className={styles.actionTitle}>
                {data.passwordRequired
                  ? "Enter password to open"
                  : "Access this file"}
              </h2>
              <p className={styles.actionLead}>
                {data.passwordRequired
                  ? "The sender protected this file with a password."
                  : "Available until this link expires or is revoked."}
              </p>

              <form
                className="form-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  access(data.allowDownload ? "download" : "preview");
                }}
              >
                {data.passwordRequired && (
                  <label className="field">
                    <span>Share password</span>
                    <input
                      className="text-input"
                      type="password"
                      autoComplete="off"
                      required
                      value={password}
                      maxLength={72}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter the password"
                    />
                  </label>
                )}

                {error && (
                  <p className="field-error" role="alert">
                    <Icon name="alert" size={16} />
                    <span>{error}</span>
                  </p>
                )}

                {downloaded && (
                  <p className={styles.successLine} role="status">
                    <Icon name="check" size={16} />
                    Download started.
                  </p>
                )}

                <button
                  className="btn btn--primary btn--full btn--large"
                  disabled={Boolean(busy)}
                >
                  {busy ? (
                    <span className="spinner spinner--small" />
                  ) : (
                    <Icon
                      name={data.allowDownload ? "download" : "eye"}
                      size={15}
                    />
                  )}
                  {busy
                    ? "Opening file…"
                    : data.allowDownload
                      ? downloaded
                        ? "Download again"
                        : "Download file"
                      : "Open preview"}
                </button>

                {data.allowDownload &&
                  ["text/plain", "application/pdf"].includes(
                    data.file.mimeType
                  ) && (
                    <button
                      className="btn btn--secondary btn--full"
                      type="button"
                      disabled={
                        Boolean(busy) || (data.passwordRequired && !password)
                      }
                      onClick={() => access("preview")}
                    >
                      <Icon name="eye" size={15} />
                      Preview file
                    </button>
                  )}
              </form>

              {!data.allowDownload && (
                <p className={styles.note}>
                  The owner has enabled preview-only access for this link.
                </p>
              )}
            </div>
          </section>
        )}

        {preview && (
          <section className={styles.previewPanel}>
            <div className={styles.previewHeader}>
              <h2>File preview</h2>
              <button
                className="icon-btn"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                title="Close preview"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            {preview.blob ? (
              <Suspense fallback={<Loading />}>
                <PdfPreview blob={preview.blob} />
              </Suspense>
            ) : (
              <pre className={"text-preview " + styles.textPreview}>
                {preview.text}
              </pre>
            )}
          </section>
        )}
      </main>

      <footer className={styles.footer}>
        <Icon name="lock" size={14} />
        <span>Shared securely via ZeroTrustShare</span>
      </footer>
    </div>
  );
}
