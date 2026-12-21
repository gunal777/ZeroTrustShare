import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useVault } from "../context/vault";
import { revokeShareLink } from "../api/client";
import { formatDate } from "../utils/format";
import { useToast } from "../components/toast";
import { Empty, ErrorState, Loading } from "../components/State";
import Modal from "../components/Modal";
import Icon from "../components/Icon";
import styles from "./Links.module.css";

const statusOf = (link) =>
  link.isRevoked
    ? "revoked"
    : new Date(link.expiresAt) <= new Date()
      ? "expired"
      : "active";

const STATUS_DOT = {
  active: "status-dot--positive",
  expired: "status-dot--warning",
  revoked: "status-dot--danger",
};

export default function Links() {
  const { links, setLinks, loading, error, refresh } = useVault();
  const notify = useToast();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const counts = {
    all: links.length,
    active: links.filter((link) => statusOf(link) === "active").length,
    expired: links.filter((link) => statusOf(link) === "expired").length,
    revoked: links.filter((link) => statusOf(link) === "revoked").length,
  };

  const filtered = links.filter(
    (link) =>
      (filter === "all" || statusOf(link) === filter) &&
      (link.file?.originalName || "")
        .toLowerCase()
        .includes(query.toLowerCase())
  );

  async function copy(link) {
    try {
      await navigator.clipboard.writeText(
        window.location.origin + "/share/" + link.token
      );
      notify("Link copied.", { variant: "success" });
    } catch {
      notify("Open the link, then copy its address from your browser.", {
        variant: "danger",
      });
    }
  }

  async function revoke() {
    setBusy(true);
    try {
      await revokeShareLink(target.token);
      setLinks((current) =>
        current.map((link) =>
          link.token === target.token
            ? { ...link, isRevoked: true, updatedAt: new Date().toISOString() }
            : link
        )
      );
      setTarget(null);
      notify("Access revoked. The link no longer works.", {
        variant: "success",
      });
    } catch (err) {
      notify(err.message, { variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Shared links</h1>
          <p>
            Every active, expired, and revoked link. Revoke anytime to stop new
            access immediately.
          </p>
        </div>
        <div className="page-header-meta">
          <Link className="btn btn--primary" to="/files">
            <Icon name="plus" size={15} />
            Share a file
          </Link>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={refresh} />}

      <div className={styles.filterBar}>
        <div className={styles.tabs} aria-label="Filter links">
          {["all", "active", "expired", "revoked"].map((status) => (
            <button
              key={status}
              className={
                styles.tab + (filter === status ? " " + styles.tabActive : "")
              }
              aria-pressed={filter === status}
              onClick={() => setFilter(status)}
            >
              <span className={styles.tabNum}>
                {loading ? "—" : counts[status]}
              </span>
              <span className={styles.tabLabel}>
                {STATUS_DOT[status] && (
                  <span
                    className={"status-dot " + STATUS_DOT[status]}
                    aria-hidden="true"
                  />
                )}
                {status[0].toUpperCase() + status.slice(1)}
              </span>
            </button>
          ))}
        </div>

        <div className={styles.searchWrap}>
          <Icon name="search" size={15} />
          <input
            type="search"
            placeholder="Search links"
            aria-label="Search shared files"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <section aria-label="Share links ledger">
        <div className={styles.ledgerHeader} aria-hidden="true">
          <span>File</span>
          <span>Status</span>
          <span>Expires</span>
          <span>Access mode</span>
          <span className={styles.alignRight}>Views</span>
          <span className={styles.alignRight}>Actions</span>
        </div>

        {loading ? (
          <Loading />
        ) : filtered.length ? (
          <div className={styles.list}>
            {filtered.map((link) => {
              const status = statusOf(link);
              return (
                <article className={styles.row} key={link.token}>
                  <div className={styles.fileCell}>
                    <strong className={styles.fileName}>
                      {link.file?.originalName || "Deleted file"}
                    </strong>
                    <span className={styles.protection}>
                      <Icon
                        name={link.isPasswordProtected ? "lock" : "link"}
                        size={13}
                      />
                      {link.isPasswordProtected
                        ? "Password protected"
                        : "Link access"}
                    </span>
                  </div>

                  <span className={styles.statusCell}>
                    <span className={"badge badge--" + status}>
                      <span
                        className={"status-dot " + STATUS_DOT[status]}
                        aria-hidden="true"
                      />
                      {status}
                    </span>
                  </span>

                  <div className={styles.metaGroup}>
                    <span className={styles.monoCell}>
                      {formatDate(link.expiresAt)}
                    </span>
                    <span className={styles.accessCell}>
                      {link.allowDownload
                        ? "Download allowed"
                        : "Preview only"}
                    </span>
                    <span className={styles.monoCell + " " + styles.alignRight}>
                      {link.accessCount}
                    </span>
                  </div>

                  <div className={styles.actionsCell}>
                    {status === "active" ? (
                      <>
                        <button
                          className="icon-btn"
                          aria-label={
                            "Copy link for " + link.file?.originalName
                          }
                          title="Copy link"
                          onClick={() => copy(link)}
                        >
                          <Icon name="copy" size={16} />
                        </button>
                        <Link
                          className="icon-btn"
                          to={"/share/" + link.token}
                          aria-label={
                            "Open link for " + link.file?.originalName
                          }
                          title="Open link"
                        >
                          <Icon name="arrow" size={16} />
                        </Link>
                        <button
                          className="btn btn--small btn--danger-ghost"
                          onClick={() => setTarget(link)}
                        >
                          Revoke
                        </button>
                      </>
                    ) : (
                      <span className={styles.inactiveNote}>Inactive</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty
            icon="link"
            title={links.length ? "No matching links." : "No share links yet."}
            message={
              links.length
                ? "Try another filter or search term."
                : "Create a link from My files with an expiry and optional password."
            }
            action={
              !links.length && (
                <Link className="btn btn--secondary btn--small" to="/files">
                  Choose a file
                  <Icon name="arrow" size={14} />
                </Link>
              )
            }
          />
        )}
      </section>

      {target && (
        <Modal
          title="Revoke this share link?"
          description={target.file?.originalName}
          onClose={() => setTarget(null)}
          busy={busy}
        >
          <div className="dialog-notice">
            <Icon name="lock" size={16} />
            <p>
              The link will stop working immediately. Existing downloaded copies
              cannot be recalled. You can create a new link later.
            </p>
          </div>
          <div className="dialog-actions">
            <button
              className="btn btn--secondary"
              onClick={() => setTarget(null)}
              disabled={busy}
            >
              Keep sharing
            </button>
            <button
              className="btn btn--danger"
              onClick={revoke}
              disabled={busy}
            >
              {busy ? (
                <>
                  <span className="spinner spinner--small" />
                  Revoking…
                </>
              ) : (
                "Revoke access"
              )}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
