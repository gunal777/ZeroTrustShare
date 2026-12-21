import { useEffect, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "../context/auth";
import { VaultProvider } from "../context/VaultContext";
import { useVault } from "../context/vault";
import { useToast } from "./toast";
import Icon from "./Icon";
import { ErrorState, Loading } from "./State";
import VaultDialogs from "./VaultDialogs";
import styles from "./AppLayout.module.css";

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ZeroTrust home">
      <span className="brand-mark">
        <Icon name="shield" size={15} strokeWidth={1.6} />
      </span>
      <span className="brand-text">
        ZeroTrust <span className="brand-sub">Vault</span>
      </span>
    </Link>
  );
}

function Shell() {
  const { user, signOut } = useAuth();
  const { files, links, setUploadOpen } = useVault();
  const location = useLocation();
  const navigate = useNavigate();
  const notify = useToast();
  const [mobilePath, setMobilePath] = useState("");
  const mobileOpen = mobilePath === location.pathname;
  const setMobileOpen = (open) => setMobilePath(open ? location.pathname : "");
  const [leaving, setLeaving] = useState(false);
  const [token, setToken] = useState("");
  const mainRef = useRef(null);

  const route = location.pathname.split("/")[1];
  const title =
    { dashboard: "Overview", files: "My files", links: "Shared links" }[
      route
    ] || "Workspace";

  const activeLinkCount = links.filter(
    (link) => !link.isRevoked && new Date(link.expiresAt) > new Date()
  ).length;

  useEffect(() => {
    document.title = title + " · ZeroTrust";
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname, title]);

  async function handleLogout() {
    setLeaving(true);
    try {
      await signOut();
    } catch (err) {
      notify(err.message, { variant: "danger" });
    } finally {
      setLeaving(false);
    }
  }

  function openLink(event) {
    event.preventDefault();
    const value = token.trim().split("/share/").pop().split(/[?#]/)[0];
    if (!/^[A-Za-z0-9_-]{32}$/.test(value)) {
      return notify("Paste a valid share link or token.", {
        variant: "danger",
      });
    }
    navigate("/share/" + value);
    setToken("");
  }

  const navClass = ({ isActive }) =>
    styles.navLink + (isActive ? " " + styles.navLinkActive : "");

  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobileOpen && (
        <button
          className={styles.backdrop}
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <aside
        className={
          styles.sidebar + (mobileOpen ? " " + styles.sidebarOpen : "")
        }
      >
        <div className={styles.brandRow}>
          <Brand />
        </div>
        <div className={styles.sectionLabel}>Workspace</div>
        <nav className={styles.nav} aria-label="Main navigation">
          <NavLink to="/dashboard" className={navClass}>
            <Icon name="grid" size={16} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/files" className={navClass}>
            <Icon name="folder" size={16} />
            <span>My files</span>
            <span className={styles.navCount}>{files.length}</span>
          </NavLink>
          <NavLink to="/links" className={navClass}>
            <Icon name="link" size={16} />
            <span>Shared links</span>
            <span className={styles.navCount}>{activeLinkCount}</span>
          </NavLink>
        </nav>

        <div className={styles.sidebarBottom}>
          <div className={styles.cipherRow}>
            <span className={styles.cipherTag}>
              <span
                className="status-dot status-dot--positive"
                aria-hidden="true"
              />
              AES-256-GCM
            </span>
            <span className={styles.cipherState}>At rest</span>
          </div>
          <button
            className={styles.accountRow}
            onClick={handleLogout}
            disabled={leaving}
            aria-label="Sign out"
            title="Sign out"
          >
            <span className={styles.avatar}>
              {(user.name || user.email)[0].toUpperCase()}
            </span>
            <span className={styles.accountText}>
              <strong>{user.name || user.email.split("@")[0]}</strong>
              <small>{user.email}</small>
            </span>
            <Icon name="logout" size={15} />
          </button>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.breadcrumb}>
            <button
              className={"icon-btn " + styles.mobileToggle}
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle navigation"
              title="Toggle navigation"
              aria-expanded={mobileOpen}
            >
              <Icon name="menu" size={18} />
            </button>
            <span>Workspace</span>
            <Icon name="chevron" size={14} />
            <strong>{title}</strong>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.statusText}>
              <span
                className="status-dot status-dot--positive"
                aria-hidden="true"
              />
              Encrypted session
            </span>
            <button
              className="btn btn--primary btn--small"
              onClick={() => setUploadOpen(true)}
            >
              <Icon name="plus" size={15} />
              Upload file
            </button>
          </div>
        </header>

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className={styles.main}
        >
          <div className="page-transition" key={location.pathname}>
            <Outlet />
          </div>
        </main>

        <footer className={styles.footer}>
          <span>
            ZeroTrust Vault <span className={styles.footerDot}>·</span>{" "}
            Encrypted at rest, revocable anytime
          </span>
          <form className={styles.openLinkForm} onSubmit={openLink}>
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              aria-label="Open a share link"
              placeholder="Paste share link or token"
            />
            <button type="submit" aria-label="Open share link" title="Open share link">
              <Icon name="arrow" size={15} />
            </button>
          </form>
        </footer>
      </div>

      <VaultDialogs />
    </div>
  );
}

export default function AppLayout() {
  const { user, loading, error, check, signedOut } = useAuth();
  const location = useLocation();

  if (loading) return <Loading full />;
  if (error) {
    return (
      <div className="public-shell">
        <header className="public-shell-header">
          <Brand />
        </header>
        <div className="public-shell-center">
          <ErrorState message={error} onRetry={check} />
        </div>
      </div>
    );
  }
  if (!user) {
    return (
      <Navigate
        to="/login"
        state={signedOut ? null : { from: location.pathname }}
        replace
      />
    );
  }
  return (
    <VaultProvider key={user.id}>
      <Shell />
    </VaultProvider>
  );
}
