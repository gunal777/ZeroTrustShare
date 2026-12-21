import { useMemo, useState } from "react";
import { useVault } from "../context/vault";
import Icon from "../components/Icon";
import FileRow from "../components/FileRow";
import { Empty, ErrorState, Loading } from "../components/State";
import UploadDropzone from "../components/UploadDropzone";
import { useToast } from "../components/toast";
import { uploadFile } from "../api/client";
import styles from "./Vault.module.css";

export default function Vault() {
  const { files, setFiles, loading, error, refresh } = useVault();
  const notify = useToast();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("newest");
  const [progress, setProgress] = useState(null);

  const filtered = useMemo(
    () =>
      files
        .filter(
          (file) =>
            file.originalName.toLowerCase().includes(query.toLowerCase()) &&
            (type === "all" ||
              file.originalName.toLowerCase().endsWith("." + type))
        )
        .sort((a, b) =>
          sort === "name"
            ? a.originalName.localeCompare(b.originalName)
            : sort === "size"
              ? b.size - a.size
              : new Date(b.createdAt) - new Date(a.createdAt)
        ),
    [files, query, type, sort]
  );

  async function upload(file) {
    if (progress) return;
    setProgress({ name: file.name, percent: 0 });
    try {
      const result = await uploadFile(file, (percent) =>
        setProgress({ name: file.name, percent })
      );
      setFiles((current) => [result, ...current]);
      notify("File encrypted and added to your vault.", { variant: "success" });
    } catch (err) {
      notify(err.message, { variant: "danger" });
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>My files</h1>
          <p>Encrypted documents stored privately in your vault.</p>
        </div>
        <div className="page-header-meta">
          <span className="badge badge--neutral">
            <span
              className="status-dot status-dot--positive"
              aria-hidden="true"
            />
            {filtered.length} {filtered.length === 1 ? "file" : "files"}
          </span>
        </div>
      </div>

      <div className={styles.dropzoneWrap}>
        <UploadDropzone
          onFileAccepted={upload}
          onValidationError={(message) => notify(message, { variant: "danger" })}
          disabled={Boolean(progress)}
          progress={progress}
        />
      </div>

      {error && <ErrorState message={error} onRetry={refresh} />}

      <section className={styles.registry} aria-label="Vault file registry">
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Icon name="search" size={15} />
            <input
              type="search"
              placeholder="Search files"
              aria-label="Search files"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className={styles.filters}>
            <span className={styles.selectWrap}>
              <select
                className={styles.select}
                aria-label="File type"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="all">All types</option>
                <option value="pdf">PDF</option>
                <option value="doc">DOC</option>
                <option value="docx">DOCX</option>
                <option value="txt">TXT</option>
              </select>
              <Icon
                name="chevron"
                size={13}
                strokeWidth={1.75}
                className={styles.selectChevron}
              />
            </span>
            <span className={styles.selectWrap}>
              <select
                className={styles.select}
                aria-label="Sort files"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="newest">Newest first</option>
                <option value="name">Name A–Z</option>
                <option value="size">Largest first</option>
              </select>
              <Icon
                name="chevron"
                size={13}
                strokeWidth={1.75}
                className={styles.selectChevron}
              />
            </span>
          </div>
        </div>

        <div className={styles.tableHeader} aria-hidden="true">
          <span>File name</span>
          <span className={styles.sizeCol + " " + styles.alignRight}>Size</span>
          <span className={styles.dateCol}>Uploaded</span>
          <span className={styles.statusCol}>Status</span>
          <span className={styles.alignRight}>Actions</span>
        </div>

        {loading ? (
          <Loading />
        ) : filtered.length ? (
          <div role="list">
            {filtered.map((file) => (
              <FileRow key={file._id} file={file} />
            ))}
          </div>
        ) : (
          <Empty
            icon={files.length ? "search" : "folder"}
            title={
              files.length ? "No files found." : "Room for your first file."
            }
            message={
              files.length
                ? "Try a different name or file type."
                : "Drop a document into the upload area above to get started."
            }
          />
        )}
      </section>

      <p className={styles.footnote}>
        <Icon name="lock" size={14} />
        Only you can access these files unless you create a share link.
      </p>
    </>
  );
}
