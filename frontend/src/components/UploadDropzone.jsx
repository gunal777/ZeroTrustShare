import { useRef, useState } from "react";
import Icon from "./Icon";
import styles from "./UploadDropzone.module.css";

const ACCEPTED = ["pdf", "doc", "docx", "txt"];

export default function UploadDropzone({
  onFileAccepted,
  onValidationError,
  disabled = false,
  progress,
  stacked = false,
}) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);

  function accept(list) {
    if (disabled) return;
    if (list?.length > 1) {
      return onValidationError?.("Please upload one file at a time.");
    }
    const file = list?.[0];
    if (!file) return;
    if (!ACCEPTED.includes(file.name.split(".").pop().toLowerCase())) {
      return onValidationError?.("Choose a PDF, DOC, DOCX, or TXT file.");
    }
    if (file.size > 25 * 1024 * 1024) {
      return onValidationError?.("Files must be 25 MB or smaller.");
    }
    onFileAccepted(file);
  }

  return (
    <div
      className={
        styles.dropzone +
        (stacked ? " " + styles.stacked : "") +
        (dragging ? " " + styles.active : "") +
        (disabled ? " " + styles.busy : "")
      }
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label="Choose a file to upload"
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) input.current?.click();
      }}
      onKeyDown={(event) => {
        if (["Enter", " "].includes(event.key)) {
          event.preventDefault();
          if (!disabled) input.current?.click();
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        accept(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept=".pdf,.doc,.docx,.txt"
        hidden
        disabled={disabled}
        onChange={(event) => {
          accept(event.target.files);
          event.target.value = "";
        }}
      />
      <span className={styles.iconBox}>
        <Icon name="upload" size={16} />
      </span>
      <div className={styles.copy}>
        <h3>
          {progress
            ? progress.percent === 100
              ? "Encrypting and saving file…"
              : "Uploading file…"
            : "Drop a file here, or browse"}
        </h3>
        <p>
          {progress
            ? `${progress.name} · ${progress.percent}%`
            : "PDF, DOC, DOCX, TXT · 25 MB max"}
        </p>
      </div>
      <span className={styles.meta}>
        <span className="status-dot status-dot--positive" aria-hidden="true" />
        Encrypted on upload
      </span>
      {progress && (
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
        >
          <span
            className={styles.progressBar}
            style={{ transform: `scaleX(${progress.percent / 100})` }}
          />
        </div>
      )}
    </div>
  );
}
