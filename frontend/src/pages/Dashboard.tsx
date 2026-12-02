import SignOutButton from "../auth/SignOutButton";
import { useEffect, useState } from "react";
import type { Surprise } from "@surpriseme/shared";
import { listSurprises, requestError } from "../api/surprises";
import "../styles/dashboard.css";

export default function Dashboard() {
  const [allSurprises, setAllSurprises] = useState<Surprise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setLoading(true);
    setError("");
    let active = true;
    listSurprises().then((drafts) => { if (active) setAllSurprises(drafts); })
      .catch((error) => { if (active) setError(requestError(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);
  const [filter, setFilter] = useState("all");
  const surprises = allSurprises.filter((surprise) => filter === "all" || surprise.status === filter);

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <a className="brand dashboard-brand" href="/dashboard" aria-label="SurpriseMe dashboard">
          <span className="brand-icon" aria-hidden="true">✦</span>SurpriseMe
        </a>
        <SignOutButton />
      </header>
      <main className="dashboard-main">
        <div className="dashboard-heading">
          <div>
            <h1>Your surprises</h1>
            <p className="dashboard-description">View and manage your surprises.</p>
          </div>
          <a className="create-button" href="/surprises/new">+ New surprise</a>
        </div>
        {error && <div><p className="form-error" role="alert">{error}</p><button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button></div>}
        <section className="surprises-panel" aria-label="Surprises">
          <div className="list-toolbar">
            <h2>All surprises <span className="list-count">{allSurprises.length}</span></h2>
            <label className="status-filter">
              Status
              <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Surprise</th><th scope="col">Recipient</th><th scope="col">Delivery date</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {!loading && !error && surprises.map((surprise) => (
                  <tr key={surprise.id}>
                    <th scope="row"><a className="draft-link" href={`/surprises/${encodeURIComponent(surprise.id)}`}>{surprise.title}</a><span className="event-type">{surprise.eventType.replaceAll("-", " ")}</span></th>
                    <td>{surprise.recipientName}</td>
                    <td>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(surprise.deliverAt))}</td>
                    <td><span className={`status-badge status-${surprise.status}`}>{surprise.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!loading && !error && surprises.length === 0 && <p className="empty-list" role="status">{filter === "all" ? "No surprises yet." : "No surprises with this status."}</p>}
          {loading && <p className="empty-list" role="status">Loading surprises…</p>}
        </section>
      </main>
    </div>
  );
}
