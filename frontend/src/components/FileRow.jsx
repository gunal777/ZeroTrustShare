import { useState } from "react";
import { downloadFile, triggerBlobDownload } from "../api/client";
import { extFromName, formatBytes, formatDate } from "../utils/format";
import { useVault } from "../context/vault";
import { useToast } from "./toast";
import Icon from "./Icon";
import styles from "./FileRow.module.css";

export default function FileRow({ file, compact = false }) {
  const { setShareTarget, setDeleteTarget } = useVault();
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  const ext = extFromName(file.originalName);
  const extClass = ext.toLowerCase();

  async function download() {
    setBusy(true);

    try {
      const data = await downloadFile(file._id);
      triggerBlobDownload(data.blob, data.filename || file.originalName);
    } catch (err) {
      notify(err.message, { variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.row + (compact ? " " + styles.rowCompact : "")}
      role="listitem"
    >
      <div className={styles.nameCell}>
        <span className={"file-type file-type--" + extClass}>{ext}</span>
        <div className={styles.nameText}>
          <strong title={file.originalName}>{file.originalName}</strong>
          <span className={styles.mobileMeta}>
            {formatBytes(file.size)} · {formatDate(file.createdAt)}
          </span>
        </div>
      </div>

      <span className={styles.monoCell + " " + styles.sizeCell}>
        {formatBytes(file.size)}
      </span>

      {!compact && (
        <>
          <span className={styles.monoCell + " " + styles.dateCell}>
            {formatDate(file.createdAt)}
          </span>
          <span className={styles.statusCell}>
            <span className="badge badge--success">
              <span
                className="status-dot status-dot--positive"
                aria-hidden="true"
              />
              Encrypted
            </span>
          </span>
        </>
      )}

      <div className={styles.actions}>
        <button
          className="icon-btn"
          onClick={download}
          disabled={busy}
          aria-label={"Download " + file.originalName}
          title="Download"
        >
          {busy ? (
            <span className="spinner spinner--small" />
          ) : (
            <Icon name="download" size={16} />
          )}
        </button>
        <button
          className="icon-btn"
          onClick={() => setShareTarget(file)}
          aria-label={"Share " + file.originalName}
          title="Share"
        >
          <Icon name="link" size={16} />
        </button>
        <button
          className="icon-btn icon-btn--danger"
          onClick={() => setDeleteTarget(file)}
          aria-label={"Delete " + file.originalName}
          title="Delete"
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
    </div>
  );
}
