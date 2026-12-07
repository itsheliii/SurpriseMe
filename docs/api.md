# SurpriseMe API

How the website talks to the backend: every endpoint, what it expects and what it returns.
Source of truth is the code in `backend/src/functions/`, the rules in `shared/src/validation.ts`
and the routes in `infrastructure/stacks/api.ts`. Update this file whenever an endpoint changes.
For how the pieces fit together, see [architecture.md](architecture.md).

## Basics

- **Base URL:** the `ApiUrl` output of `SurpriseMeStack` after deploying (see README).
  The website reads it from `VITE_API_BASE_URL` locally, or from `config.json` when hosted.
- **Format:** JSON in and out. Send `Content-Type: application/json`.
- **Login:** endpoints marked *Login* need the signed-in user's Cognito token:
  `Authorization: Bearer <access token>`. Without a valid token, API Gateway answers
  `401 {"message":"Unauthorized"}` before our code runs.
- **Rate limit:** every route allows 15 requests per second (bursts up to 30). Above that,
  API Gateway answers `429`.
- **Errors from our code** always look like `{"error": "Human-readable message"}`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid input or not allowed right now (the message says why) |
| 401 | Not signed in |
| 404 | Not found, **or not yours**. Both get the same answer on purpose, so strangers learn nothing |
| 500 | Unexpected problem. Never contains details |

- **Dates** are ISO 8601 strings with a time and time zone, e.g. `2026-12-01T09:00:00Z`.
- **"Before the reveal"** below means: status is not `delivered` or `cancelled`, **and** `deliverAt`
  hasn't passed yet. The time counts even while the status is still `draft`.

## The Surprise object

```json
{
  "id": "0b6f8f9e-2c1d-4c3b-9a8e-1f2d3c4b5a69",
  "ownerId": "cognito-user-id",
  "title": "Happy 30th, Sam!",
  "eventType": "birthday",
  "revealStyle": "confetti",
  "recipientName": "Sam",
  "recipientEmail": "sam@example.com",
  "recipientPhone": "+16175551234",
  "deliverAt": "2026-12-01T09:00:00Z",
  "status": "draft",
  "photo": { "id": "…", "contentType": "image/jpeg", "sizeBytes": 204800 },
  "createdAt": "2026-11-20T10:00:00.000Z",
  "updatedAt": "2026-11-20T10:00:00.000Z"
}
```

- `eventType`: `birthday`, `anniversary`, `wedding`, `graduation`, `thank-you`, `just-because`,
  `get-well-soon`, `new-baby`, `farewell`, `sorry`, `good-luck`
- `revealStyle`: `confetti`, `gift-unwrap`, `scratch-off`, `simple-fade`
- `status`: `draft`, `scheduled`, `delivered`, `cancelled`. Today a surprise stays `draft` until
  cancelled; nothing sets `scheduled` or `delivered` yet (the reveal email doesn't change the status).
- `recipientEmail`, `recipientPhone` and `photo` are optional and may be missing.

## All endpoints

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| POST | `/surprises` | Login | Create a surprise |
| GET | `/surprises` | Login | List my surprises |
| GET | `/surprises/{id}` | Login | Get one of my surprises |
| PATCH | `/surprises/{id}` | Login | Edit one of my surprises |
| DELETE | `/surprises/{id}` | Login | Cancel one of my surprises |
| POST | `/surprises/{id}/share-link` | Login | Make the recipient's private link |
| POST | `/surprises/{id}/photos/upload-url` | Login | Get a temporary link to upload the photo |
| POST | `/surprises/{id}/photos/confirm` | Login | Attach the uploaded photo |
| POST | `/surprises/{id}/messages` | Login | Owner adds a message |
| POST | `/surprises/{id}/invites` | Login | Make an invite link for friends |
| POST | `/contribute/{token}/messages` | Public | An invited friend adds a message |
| GET | `/open/{token}` | Public | The recipient opens their surprise |

For every `{id}` endpoint: `400` if the id isn't a valid UUID, `404` if the surprise is missing or not yours.

## Surprises

### POST /surprises

| Field | Required | Rule |
| --- | --- | --- |
| `title` | yes | 1–100 characters |
| `eventType` | yes | one of the event types above |
| `revealStyle` | yes | one of the reveal styles above |
| `recipientName` | yes | 1–100 characters |
| `recipientEmail` | no | valid email |
| `recipientPhone` | no | international format, `+` then 8–15 digits |
| `deliverAt` | yes | ISO date-time, **must be in the future** |

Returns `201` with the new Surprise (`status: "draft"`). The owner is always the signed-in user;
`ownerId`, `status` or `id` in the body are ignored.

### GET /surprises

Returns `200 {"surprises": [Surprise, ...]}`, newest first. Only the signed-in user's surprises.

### GET /surprises/{id}

Returns `200 {"surprise": Surprise}`.

### PATCH /surprises/{id}

Body: any subset of the POST /surprises fields, same rules. A new `deliverAt` must be in the future.
`"recipientEmail": null` removes the email (and with it the reveal email).
Only **before the reveal**. Returns `200` with the updated Surprise
**(not wrapped in `{"surprise": ...}`, unlike GET)**. An empty body is rejected (`400`).

### DELETE /surprises/{id}

Cancels: the surprise is kept with `status: "cancelled"`, its share and invite links stop working,
and its reveal email is unscheduled.
Returns `204` with no body.

### POST /surprises/{id}/share-link

No body. Returns `200 {"link": "https://<site>/open/<token>"}`.
The server stores only a hash of the token, so the link exists only in this answer: show or copy
it right away. Calling again makes a **new** link, and the old one stops working.

## Photo (one per surprise)

Uploading takes three steps, so the file goes straight to S3 instead of through the backend:

1. `POST /surprises/{id}/photos/upload-url` with `{"contentType": "image/jpeg", "sizeBytes": 204800}`.
   - Types: `image/jpeg`, `image/png`, `image/webp`. Size: 1 byte to 5 MB.
   - Only **before the reveal**, and only if the surprise has no photo yet.
   - Returns `200 {"uploadUrl": "https://…", "photoId": "…"}`. The link works for **5 minutes**.
2. `PUT` the file to `uploadUrl` with the headers `Content-Type: <same type>` and
   `If-None-Match: *`, and the same size as announced. No `Authorization` header.
3. `POST /surprises/{id}/photos/confirm` with `{"photoId": "…"}`.
   - The server checks the uploaded file's type and size again, then attaches it.
   - Returns `200` with `{"id", "contentType", "sizeBytes"}`.
   - `400 "Upload the photo before confirming it"` if step 2 didn't happen.
   - Confirming the same photo again is harmless and returns the same answer.

## Messages and invites

Message body (both message endpoints):

| Field | Required | Rule |
| --- | --- | --- |
| `authorName` | yes | 1–60 characters |
| `text` | yes | 1–1000 characters |
| `hidden` | no | `true`/`false`, default `false` |
| `unlockAt` | no | ISO date-time; the text stays empty on the open page until then |

Max 50 messages per surprise, all only **before the reveal**.

### POST /surprises/{id}/messages

Returns `201` with the message: `id`, `surpriseId`, `authorName`, `text`, `hidden`, `unlockAt`, `createdAt`.

### POST /surprises/{id}/invites

No body. Returns `201 {"link": "https://<site>/contribute/<token>", "expiresAt": "…"}`.
Valid for 30 days. Like share links, the link exists only in this answer.
Refused (`400`) for delivered or cancelled surprises.

### POST /contribute/{token}/messages (public)

`token` is the last part of the invite link. Returns `201 {"id": "…"}` and nothing about the surprise.
`404` for a malformed, unknown, expired or cancelled invite; `400` once the reveal has passed.

## GET /open/{token} (public)

The recipient's page. `token` is the last part of the share link, or of the link in the reveal
email (those start with `e-`). The server decides what is shown:

Before `deliverAt`:

```json
{ "state": "countdown", "deliverAt": "2026-12-01T09:00:00Z", "recipientName": "Sam" }
```

At or after `deliverAt`:

```json
{
  "state": "open",
  "title": "Happy 30th, Sam!",
  "eventType": "birthday",
  "revealStyle": "confetti",
  "recipientName": "Sam",
  "messages": [{ "id": "…", "authorName": "Alex", "text": "Happy birthday!", "hidden": false }],
  "photoUrls": [],
  "giftCards": []
}
```

- A message with a future `unlockAt` comes back with `text: ""` until that time.
- `photoUrls` holds a temporary link to the surprise's photo (valid 15 minutes; the page's
  "Refresh surprise" asks for a new one). Empty when there is no photo. Never sent before the reveal.
- `giftCards` stays empty until gift cards exist.
- `404` for a malformed, unknown or cancelled link.

## Reveal email (automatic, no endpoint)

If a surprise has a `recipientEmail`, the recipient gets an email at `deliverAt` with a private link
`https://<site>/open/e-<token>`. It is scheduled, moved or cancelled automatically whenever the
surprise is created, edited or cancelled. At most one email is sent per delivery time.
New AWS accounts can only email addresses verified in SES until production access is granted.

## Not built yet

- Gift cards
- A way for the owner to see or edit messages after saving them

## Known issues

- The owner can still create an invite after the reveal time while the status is `draft`;
  friends then get "too late" when they use it.
- Photos: the backend allows exactly one photo per surprise, but `LIMITS.maxPhotosPerSurprise`
  in `shared/` is 20.
