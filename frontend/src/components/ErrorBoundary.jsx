import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="public-shell">
          <div className="public-shell-center">
            <div className="empty-state">
              <h3>Something did not load correctly</h3>
              <p>Please reload the page to return to your workspace.</p>
              <button
                className="btn btn--primary"
                onClick={() => window.location.reload()}
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
