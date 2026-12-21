import { Link } from "react-router-dom";
import { Brand } from "../components/AppLayout";
import styles from "./SharedAccess.module.css";

export default function NotFound() {
  return (
    <div className="public-shell">
      <header className="public-shell-header">
        <Brand />
      </header>
      <main className="public-shell-center">
        <div className={styles.notFound}>
          <span className={styles.notFoundCode}>404</span>
          <h1>This page wandered off.</h1>
          <p>The address may be incorrect, or the page has moved.</p>
          <Link className="btn btn--primary" to="/">
            Back to your workspace
          </Link>
        </div>
      </main>
    </div>
  );
}
