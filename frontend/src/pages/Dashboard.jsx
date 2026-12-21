import { Link } from "react-router-dom";
import { useAuth } from "../context/auth";
import { useVault } from "../context/vault";
import { extFromName, formatBytes, formatDate } from "../utils/format";
import FileRow from "../components/FileRow";
import Icon from "../components/Icon";
import { Empty, ErrorState, Loading } from "../components/State";
import styles from "./Dashboard.module.css";

const TYPE_META = [
  { key: "PDF", color: "var(--series-pdf)" },
  { key: "DOCX", color: "var(--series-docx)" },
  { key: "DOC", color: "var(--series-doc)" },
  { key: "TXT", color: "var(--series-txt)" },
];

export default function Dashboard() {
  const { user } = useAuth();
  const { files, links, loading, error, refresh, setUploadOpen } = useVault();

  const now = new Date();
  const active = links.filter(
    (link) => !link.isRevoked && new Date(link.expiresAt) > now
  );
  const expired = links.filter(
    (link) => !link.isRevoked && new Date(link.expiresAt) <= now
  );
  const revoked = links.filter((link) => link.isRevoked);

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const accesses = links.reduce((sum, link) => sum + link.accessCount, 0);
  const [storageNum, storageUnit] = formatBytes(totalBytes).split(" ");

  const typeStats = TYPE_META.map((meta) => {
    const matching = files.filter(
      (file) => extFromName(file.originalName) === meta.key
    );
    const bytes = matching.reduce((sum, file) => sum + file.size, 0);
    const pct = totalBytes > 0 ? Math.round((bytes / totalBytes) * 100) : 0;
    return { ...meta, count: matching.length, bytes, pct };
  });

  const linkStats = [
    {
      key: "Active",
      count: active.length,
      dot: "status-dot--positive",
      color: "var(--positive)",
    },
    {
      key: "Expired",
      count: expired.length,
      dot: "status-dot--warning",
      color: "var(--warning)",
    },
    {
      key: "Revoked",
      count: revoked.length,
      dot: "status-dot--danger",
      color: "var(--danger)",
    },
  ];

  const activities = [
    ...files.map((file) => ({
      id: "f-" + file._id,
      tone: "positive",
      title: "File uploaded",
      text: file.originalName,
      date: file.createdAt,
    })),
    ...links.map((link) => ({
      id: "l-" + link._id,
      tone: link.isRevoked ? "danger" : "accent",
      title: link.isRevoked ? "Link revoked" : "Link created",
      text: link.file?.originalName || "Deleted file",
      date: link.isRevoked ? link.updatedAt : link.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  const firstName = (user.name || user.email.split("@")[0]).split(" ")[0];

  return (
    <>
      {error && <ErrorState message={error} onRetry={refresh} />}

      <section className={styles.heroBand}>
        <div className={styles.intro}>
          <span className={styles.dateLine}>
            {now.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </span>
          <h1>Welcome back, {firstName}.</h1>
          <p>Encrypted files and expiring share links, under your control.</p>
          <div className={styles.introActions}>
            <button
              className="btn btn--primary"
              onClick={() => setUploadOpen(true)}
            >
              <Icon name="upload" size={15} />
              Add a file
            </button>
            <Link className="text-link" to="/links">
              Manage share links
              <Icon name="arrow" size={14} />
            </Link>
          </div>
        </div>

        <div className={styles.readout} aria-label="Vault statistics">
          <div className={styles.primaryStat}>
            <span className={styles.primaryStatLabel}>Encrypted storage</span>
            <strong className={styles.primaryStatValue}>
              {loading ? (
                "—"
              ) : (
                <>
                  {storageNum}
                  <span className={styles.primaryStatUnit}>{storageUnit}</span>
                </>
              )}
            </strong>
          </div>
          <div className={styles.ticker}>
            <div className={styles.tickerItem}>
              <strong className={styles.tickerValue}>
                {loading ? "—" : files.length}
              </strong>
              <span className={styles.tickerLabel}>Files</span>
            </div>
            <div className={styles.tickerItem}>
              <strong className={styles.tickerValue}>
                {loading ? "—" : active.length}
              </strong>
              <span className={styles.tickerLabel}>Active links</span>
            </div>
            <div className={styles.tickerItem}>
              <strong className={styles.tickerValue}>
                {loading ? "—" : accesses}
              </strong>
              <span className={styles.tickerLabel}>Accesses</span>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.ledgerBand} aria-label="Vault composition">
        <div className={styles.ledgerBlock}>
          <div className={styles.blockHeader}>
            <h2>Storage by file type</h2>
            <span className={styles.blockMeta}>
              {loading ? "—" : `${files.length} files · 25 MB max each`}
            </span>
          </div>
          <div className={styles.ruler} aria-hidden="true">
            {totalBytes > 0 &&
              typeStats
                .filter((item) => item.bytes > 0)
                .map((item) => (
                  <span
                    key={item.key}
                    className={styles.segment}
                    title={`${item.key}: ${formatBytes(item.bytes)} (${item.pct}%)`}
                    style={{
                      width: `${Math.max((item.bytes / totalBytes) * 100, 2)}%`,
                      background: item.color,
                    }}
                  />
                ))}
          </div>
          <div className={styles.typeLegend}>
            {typeStats.map((item) => (
              <div className={styles.legendItem} key={item.key}>
                <span className={styles.legendKey + " " + styles.legendKeyMono}>
                  <span
                    className={styles.swatch}
                    style={{ background: item.color }}
                  />
                  {item.key}
                </span>
                <strong className={styles.legendVal}>
                  {loading ? "—" : formatBytes(item.bytes)}
                </strong>
                <span className={styles.legendSub}>
                  {loading
                    ? "—"
                    : `${item.count} ${item.count === 1 ? "file" : "files"} · ${item.pct}%`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.ledgerBlock}>
          <div className={styles.blockHeader}>
            <h2>Link health</h2>
            <span className={styles.blockMeta}>
              {loading ? "—" : `${links.length} total`}
            </span>
          </div>
          <div className={styles.ruler} aria-hidden="true">
            {links.length > 0 &&
              linkStats
                .filter((item) => item.count > 0)
                .map((item) => (
                  <span
                    key={item.key}
                    className={styles.segment}
                    title={`${item.key}: ${item.count}`}
                    style={{
                      width: `${(item.count / links.length) * 100}%`,
                      background: item.color,
                    }}
                  />
                ))}
          </div>
          <div className={styles.healthLegend}>
            {linkStats.map((item) => (
              <div className={styles.legendItem} key={item.key}>
                <span className={styles.legendKey}>
                  <span className={"status-dot " + item.dot} />
                  {item.key}
                </span>
                <strong className={styles.legendVal}>
                  {loading ? "—" : item.count}
                </strong>
                <span className={styles.legendSub}>
                  {loading
                    ? "—"
                    : `${links.length > 0 ? Math.round((item.count / links.length) * 100) : 0}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={styles.lowerSplit}>
        <section className={styles.listBlock}>
          <div className={styles.sectionTop}>
            <h2>
              Recent files{" "}
              <span className={styles.countMuted}>{files.length}</span>
            </h2>
            <Link className="text-link" to="/files">
              View all
              <Icon name="arrow" size={14} />
            </Link>
          </div>
          {loading ? (
            <Loading />
          ) : files.length ? (
            <div className={styles.filesList} role="list">
              {files.slice(0, 5).map((file) => (
                <FileRow key={file._id} file={file} compact />
              ))}
            </div>
          ) : (
            <Empty
              title="No files yet"
              message="Add your first file. It is encrypted before it is stored."
              action={
                <button
                  className="btn btn--secondary btn--small"
                  onClick={() => setUploadOpen(true)}
                >
                  <Icon name="plus" size={14} />
                  Add a file
                </button>
              }
            />
          )}
        </section>

        <section className={styles.listBlock}>
          <div className={styles.sectionTop}>
            <h2>Activity log</h2>
            <span className={styles.countMuted}>Latest</span>
          </div>
          {loading ? (
            <Loading />
          ) : activities.length ? (
            <div className={styles.logList}>
              {activities.map((item) => (
                <div className={styles.logItem} key={item.id}>
                  <span className={styles.logTime}>
                    {formatDate(item.date)}
                  </span>
                  <span className={styles.logDotWrap} aria-hidden="true">
                    <span className={"status-dot status-dot--" + item.tone} />
                  </span>
                  <div className={styles.logBody}>
                    <span className={styles.logTitle}>{item.title}</span>
                    <p className={styles.logFile} title={item.text}>
                      {item.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon="activity"
              title="No activity yet"
              message="Uploads and share link changes will appear here."
            />
          )}
        </section>
      </div>
    </>
  );
}
