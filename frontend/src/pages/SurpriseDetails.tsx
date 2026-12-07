import { appConfig } from "../auth/runtime-config";
import SignOutButton from "../auth/SignOutButton";
import { useEffect, useState,  type ChangeEvent } from "react";
import { ALLOWED_IMAGE_TYPES, type Surprise } from "@surpriseme/shared";
import { uploadPhoto } from "../api/photos";
import { validatePhotos } from "./creation-validation";
import { ApiError } from "../api/client";
import { getSurprise, cancelSurprise, createShareLink, requestError } from "../api/surprises";
import "../styles/dashboard.css";
import "../styles/surprise-details.css";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function SurpriseDetails({ id }: { id: string }) {
  const [surprise, setSurprise] = useState<Surprise | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLink, setConfirmLink] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setPhotoError("");
    setLoading(true); setError(""); setSurprise(null);
    setLink(""); setActionError(""); setConfirmCancel(false); setConfirmLink(false);
    getSurprise(id).then((result) => { if (active) setSurprise(result); })
      .catch((error) => {
        if (active && !(error instanceof ApiError && error.status === 404)) setError(requestError(error));
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, attempt]);

  async function addPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    const validationError = validatePhotos([file], 0);
    setPhotoError(validationError ?? "");
    if (validationError) return;

    setUploading(true);
    try {
      const photo = await uploadPhoto(id, file);
      setSurprise(current => current?.id === id ? { ...current, photo } : current);
    } catch (error) {
      setPhotoError(requestError(error));
    } finally {
      setUploading(false);
    }
  }

  async function generateLink() {
    setBusy(true); setActionError(""); setCopied(false);
    try { setLink(await createShareLink(id)); setConfirmLink(false); }
    catch (error) { setActionError(requestError(error)); }
    finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true); setActionError("");
    try {
      await cancelSurprise(id);
      setSurprise((current) => current ? { ...current, status: "cancelled" } : current);
      setLink(""); setConfirmCancel(false); setConfirmLink(false);
    } catch (error) { setActionError(requestError(error)); }
    finally { setBusy(false); }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setActionError(""); }
    catch { setActionError("Copy wasn't available. Select the link and copy it manually."); }
  }
  const editable = surprise && surprise.status !== "delivered" && surprise.status !== "cancelled";

  const canUpload = editable && !surprise.photo && Date.parse(surprise.deliverAt) > Date.now();

  return <div className="dashboard">
    <header className="dashboard-header">
      <a className="brand dashboard-brand" href="/dashboard" aria-label="SurpriseMe dashboard"><span className="brand-icon" aria-hidden="true">✦</span>SurpriseMe</a>
      <a className="home-link" href="/dashboard">Back to dashboard</a>
      <SignOutButton />
    </header>
    <main className="dashboard-main detail-main" aria-busy={loading}>
      {loading ? <p role="status">Loading surprise…</p> : error ? <>
        <h1>Couldn't load surprise</h1><p className="form-error" role="alert">{error}</p>
        <button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button>
      </> : !surprise ? <>
        <h1>Surprise not found</h1><p className="dashboard-description">This surprise doesn't exist or isn't available to your account.</p>
      </> : <>
        <div className="dashboard-heading"><div><p className="detail-eyebrow">Surprise details</p><h1 className="detail-title">{surprise.title}</h1></div>
          {editable && <a className="create-button" href={`/surprises/new?draft=${encodeURIComponent(surprise.id)}`}>Edit surprise</a>}
        </div>
        <section className="detail-panel" aria-labelledby="overview-title">
          <div className="detail-section-heading"><h2 id="overview-title">Overview</h2><span className={`status-badge status-${surprise.status}`}>{surprise.status}</span></div>
          <dl className="detail-grid">
            <div><dt>Recipient</dt><dd>{surprise.recipientName}</dd></div>
            <div><dt>Recipient email</dt><dd>{surprise.recipientEmail || "Not added"}</dd></div>
            <div><dt>Occasion</dt><dd className="detail-capitalize">{surprise.eventType.replaceAll("-", " ")}</dd></div>
            <div><dt>Reveal style</dt><dd className="detail-capitalize">{surprise.revealStyle.replaceAll("-", " ")}</dd></div>
            <div><dt>Reveal time</dt><dd><time dateTime={surprise.deliverAt}>{formatDate(surprise.deliverAt)}</time><span className="detail-timezone">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span></dd></div>
            <div><dt>Last saved</dt><dd><time dateTime={surprise.updatedAt}>{formatDate(surprise.updatedAt)}</time></dd></div>
          </dl>
        </section>
        <section className="detail-panel" aria-labelledby="content-title">
          <h2 id="content-title">Message &amp; photos</h2>
          <p className="detail-empty">Messages you add are shown to the recipient at the reveal.</p>

          {surprise.photo ? (
            <p>
              Photo attached ({surprise.photo.contentType},{" "}
              {Math.ceil(surprise.photo.sizeBytes / 1024)} KB).
            </p>
          ) : (
            <p className="detail-empty">No photo attached.</p>
          )}

          {canUpload && (
            <>
              <label htmlFor="surprise-photo">Add a photo</label>
              <input
                id="surprise-photo"
                type="file"
                accept={ALLOWED_IMAGE_TYPES.join(",")}
                disabled={uploading || busy}
                onChange={addPhoto}
              />
            </>
          )}

          {uploading && <p role="status">Uploading photo…</p>}
          {photoError && <p className="form-error" role="alert">{photoError}</p>}
        </section>        
        <section className="detail-panel" aria-labelledby="delivery-title">
          <h2 id="delivery-title">Delivery & sharing</h2>
          <p className="detail-empty">{appConfig.emailDeliveryEnabled
            ? (surprise.recipientEmail ? "Email delivery is enabled for this surprise." : "Copy the link to share this surprise yourself.")
            : "Automatic email delivery is not enabled."} You can copy the recipient link below.</p>
          {surprise.status !== "cancelled" && <>
            <button className="create-button detail-new-link" type="button" disabled={busy} onClick={() => setConfirmLink(true)}>{link ? "Replace recipient link" : "Generate recipient link"}</button>
            {confirmLink && <div className="action-confirmation">
              <p>Generating a link replaces any previous recipient link. Copy the new link now; it can't be retrieved later.</p>
              <button type="button" disabled={busy} onClick={generateLink}>Generate new link</button>{" "}
              <button type="button" disabled={busy} onClick={() => setConfirmLink(false)}>Keep existing link</button>
            </div>}
            {link && <div className="recipient-link"><label htmlFor="recipient-link">Recipient link</label><input id="recipient-link" value={link} readOnly onFocus={(event) => event.target.select()} /><button type="button" disabled={busy} onClick={copyLink}>Copy link</button>{copied && <span role="status">Copied</span>}</div>}
          </>}
          {editable && <div className="cancellation-actions">
            {!confirmCancel ? <button type="button" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancel surprise</button> : <div className="action-confirmation">
              <p>Cancel this surprise? Its recipient link will stop working and it can no longer be edited.</p>
              <button type="button" disabled={busy} onClick={cancel}>Confirm cancellation</button>{" "}
              <button type="button" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep surprise</button>
            </div>}
          </div>}
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
        </section>
      </>}
    </main>
  </div>;
}
