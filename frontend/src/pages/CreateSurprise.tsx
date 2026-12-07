import { appConfig } from "../auth/runtime-config";
import SignOutButton from "../auth/SignOutButton";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ALLOWED_IMAGE_TYPES, EVENT_TYPES, REVEAL_STYLES, LIMITS, addMessageSchema, createSurpriseSchema } from "@surpriseme/shared";
import { addMessage } from "../api/messages";
import { uploadPhoto } from "../api/photos";
import { validatePhotos } from "./creation-validation";
import { getSurprise, createSurprise, updateSurprise, requestError } from "../api/surprises";
import "../styles/dashboard.css";
import "../styles/create-surprise.css";

export default function CreateSurprise() {
  const draftId = new URLSearchParams(window.location.search).get("draft");
  const [details, setDetails] = useState({ title: "", recipientName: "", recipientEmail: "", eventType: "birthday", revealStyle: "simple-fade", deliverAt: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(draftId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [hasAttachedPhoto, setHasAttachedPhoto] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!draftId) return;
    let active = true;
    getSurprise(draftId).then((draft) => {
      if (!active) return;
      if (draft.status === "delivered" || draft.status === "cancelled") throw new Error("This surprise cannot be edited.");
      // datetime-local shows the user's local time; storage uses UTC ISO dates.
      const date = new Date(draft.deliverAt);
      const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setDetails({ title: draft.title, recipientName: draft.recipientName, recipientEmail: draft.recipientEmail ?? "", eventType: draft.eventType, revealStyle: draft.revealStyle, deliverAt: localDate });
      setHasAttachedPhoto(Boolean(draft.photo));
    }).catch((error) => {
      if (active) { setError(requestError(error)); setLoadFailed(true); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [draftId]);

  function change(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setDetails({ ...details, [event.target.name]: event.target.value });
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const date = new Date(details.deliverAt);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      setError("Choose a reveal date and time in the future."); return;
    }
    const parsed = createSurpriseSchema.safeParse({ ...details, recipientEmail: details.recipientEmail.trim() || undefined, deliverAt: date.toISOString() });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check your details."); return; }
    // A message is optional, but if there is one it needs a "From" name (same rules as the backend).
    const messageInput = message.trim() ? { authorName: authorName.trim(), text: message.trim() } : null;
    if (messageInput) {
      const checked = addMessageSchema.safeParse(messageInput);
      if (!checked.success) {
        setError(messageInput.authorName ? (checked.error.issues[0]?.message ?? "Check your message.") : "Add your name in \"From\" to sign the message.");
        return;
      }
    }
    if (selectedPhoto) {
      const photoError = validatePhotos([selectedPhoto], 0);
      if (photoError) {
        setError(photoError);
        return;
      }
    }
    setBusy(true);
    try {
      const existingId = draftId ?? savedId;
      const saved = existingId
        ? await updateSurprise(existingId, { ...parsed.data, recipientEmail: parsed.data.recipientEmail ?? null })
        : await createSurprise(parsed.data);

      setSavedId(saved.id);

      if (selectedPhoto) {
        await uploadPhoto(saved.id, selectedPhoto);
        // Don't upload it again if a later step fails and the user retries.
        setSelectedPhoto(null);
        setHasAttachedPhoto(true);
      }

      if (messageInput) {
        await addMessage(saved.id, messageInput);
        setMessage("");
      }

      window.location.assign(`/surprises/${encodeURIComponent(saved.id)}`);
    } catch (error) {
      setError(requestError(error));
      setBusy(false);
    }
  }

  return <div className="dashboard">
    <header className="dashboard-header">
      <a className="brand dashboard-brand" href="/dashboard" aria-label="SurpriseMe dashboard"><span className="brand-icon" aria-hidden="true">✦</span>SurpriseMe</a>
      <a className="home-link" href="/dashboard">Back to dashboard</a>
      <SignOutButton />
    </header>
    <main className="dashboard-main creation-main">
      <h1>{draftId ? "Edit surprise" : "Create a surprise"}</h1>
      <p className="dashboard-description">Set the recipient, occasion, and reveal time.</p>
      <p className="local-draft-note">{appConfig.emailDeliveryEnabled
        ? "Add a recipient email to send the link at reveal time. Leave it blank to share the link yourself."
        : "Surprise details are saved to your account. Automatic email delivery is not enabled."}</p>
      <form onSubmit={save} className="creation-form">
        <fieldset disabled={loading || busy || loadFailed}>
          <legend>Surprise details</legend>
          <label htmlFor="title">Title</label>
          <input id="title" name="title" value={details.title} onChange={change} maxLength={LIMITS.titleMaxLength} required placeholder="e.g. Happy birthday, Sam!" />
          <div className="form-columns">
            <div><label htmlFor="recipientName">Recipient name</label><input id="recipientName" name="recipientName" value={details.recipientName} onChange={change} maxLength={100} required /></div>
            <div><label htmlFor="recipientEmail">Recipient email <span>(optional)</span></label><input id="recipientEmail" name="recipientEmail" type="email" value={details.recipientEmail} onChange={change} /></div>
          </div>
          <div className="form-columns">
            <div><label htmlFor="eventType">Occasion</label><select id="eventType" name="eventType" value={details.eventType} onChange={change}>{EVENT_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("-", " ")}</option>)}</select></div>
            <div><label htmlFor="revealStyle">Reveal style</label><select id="revealStyle" name="revealStyle" value={details.revealStyle} onChange={change}>{REVEAL_STYLES.map((style) => <option key={style} value={style}>{style.replaceAll("-", " ")}</option>)}</select></div>
          </div>
          <label htmlFor="deliverAt">Reveal date and time</label>
          <input id="deliverAt" name="deliverAt" type="datetime-local" value={details.deliverAt} onChange={change} required aria-describedby="time-help" />
          <p className="field-help" id="time-help">In your local time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
        </fieldset>
        <fieldset disabled={loading || busy || loadFailed}>
          <legend>Message & photos</legend>
          <p className="field-help">Your message and photo are added when you save. The recipient sees them at the reveal.{draftId ? " A message written here is added as a new message." : ""}</p>
          <label htmlFor="authorName">From <span>(your name, shown with the message)</span></label>
          <input id="authorName" value={authorName} onChange={(event) => { setAuthorName(event.target.value); setError(""); }} maxLength={60} placeholder="e.g. Alex" />
          <label htmlFor="message">Your message</label>
          <textarea id="message" rows={4} value={message} onChange={(event) => { setMessage(event.target.value); setError(""); }} maxLength={LIMITS.messageMaxLength} placeholder="Write something they'll love…" />
          <label htmlFor="photos">Photos</label>
          {hasAttachedPhoto ? (<p className="field-help">Photo already attached.</p>) : (<input id="photos" className="photo-input" type="file" accept={ALLOWED_IMAGE_TYPES.join(",")} onChange={(event) => {setSelectedPhoto(event.currentTarget.files?.[0] ?? null); setError("");}} />)}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="creation-actions"><a className="home-link" href="/dashboard">Cancel</a><button type="submit" className="create-button" disabled={loading || busy || loadFailed}>{loading ? "Loading…" : busy ? "Saving…" : draftId ? "Save changes" : "Create surprise"}</button></div>
      </form>
    </main>
  </div>;
}
