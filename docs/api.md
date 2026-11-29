# SurpriseMe API

How the website talks to the backend: every endpoint, what it expects and what it returns.
Source of truth is the code in `backend/src/functions/` and the rules in `shared/src/validation.ts`.
Update this file whenever an endpoint is added or changed.

## Basics

- **Base URL:** the `ApiUrl` output of the `SurpriseMeApi` stack after deploying (see README).
- **Format:** request and response bodies are JSON. Send `Content-Type: application/json`.
- **Login:** endpoints marked *Login* need the signed-in user's Cognito token:
  `Authorization: Bearer <access token>`. Without a valid token, API Gateway answers
  `401 {"message":"Unauthorized"}` before our code runs.
- **Errors from our code** always look like `{"error": "Human-readable message"}`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid input (the message says what is wrong, e.g. "Use international format, e.g. +16175551234") |
| 401 | Not signed in |
| 404 | Not found, **or not yours**. Both get the same answer on purpose, so strangers learn nothing |
| 500 | Unexpected problem. Never contains details |

- **Dates** are ISO 8601 strings with a time and time zone, e.g. `2026-12-01T09:00:00Z`.
  Convert the user's local time to this format before sending.

## The Surprise object

Returned by several endpoints:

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
  "createdAt": "2026-11-20T10:00:00.000Z",
  "updatedAt": "2026-11-20T10:00:00.000Z"
}
```

- `eventType`: `birthday`, `anniversary`, `wedding`, `graduation`, `thank-you`, `just-because`
- `revealStyle`: `confetti`, `gift-unwrap`, `scratch-off`, `simple-fade`
- `status`: `draft`, `scheduled`, `delivered`, `cancelled`. Today every surprise stays `draft`
  until cancelled; `scheduled` and `delivered` arrive with scheduled delivery.
- `recipientEmail` and `recipientPhone` are optional and may be missing.

## Endpoints on main

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| POST | `/surprises` | Login | Create a surprise |
| GET | `/surprises` | Login | List my surprises |
| GET | `/surprises/{id}` | Login | Get one of my surprises |
| PATCH | `/surprises/{id}` | Login | Edit one of my surprises |
| DELETE | `/surprises/{id}` | Login | Cancel one of my surprises |
| POST | `/surprises/{id}/share-link` | Login | Make the recipient's private link |
| GET | `/open/{token}` | Public | The recipient opens their surprise |

### POST /surprises

Body:

| Field | Required | Rule |
| --- | --- | --- |
| `title` | yes | 1–100 characters |
| `eventType` | yes | one of the event types above |
| `revealStyle` | yes | one of the reveal styles above |
| `recipientName` | yes | 1–100 characters |
| `recipientEmail` | no | valid email |
| `recipientPhone` | no | international format, `+` then 8–15 digits |
| `deliverAt` | yes | ISO date-time, **must be in the future** |

Returns `201` with the new Surprise object (`status: "draft"`). The owner is always the
signed-in user; `ownerId` or `status` sent in the body are ignored.

### GET /surprises

Returns `200 {"surprises": [Surprise, ...]}`, newest first. Only the signed-in user's surprises.

### GET /surprises/{id}

Returns `200 {"surprise": Surprise}`. `400` if the id isn't a valid UUID, `404` if missing or not yours.

### PATCH /surprises/{id}

Body: any subset of the POST /surprises fields, same rules. Returns `200` with the updated
Surprise object **(not wrapped in `{"surprise": ...}`, unlike GET)**.
Delivered or cancelled surprises can't be edited. An empty body is rejected.

### DELETE /surprises/{id}

Cancels the surprise: it is kept with `status: "cancelled"`, and its share link stops working.
Returns `204` with no body.

### POST /surprises/{id}/share-link

No body. Returns `200 {"link": "https://<site>/open/<token>"}`.
The link exists only in this answer (the server stores just a hash of it), so show or copy it
right away. Calling again makes a **new** link, and the old one stops working.

### GET /open/{token} (public)

The recipient's page. `token` is the last part of the share link. The server decides what is
shown, based on the current time:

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
  "messages": [],
  "photoUrls": [],
  "giftCards": []
}
```

`404` for a malformed, unknown or cancelled link. `messages` fill in with PR #1 (below);
`photoUrls` and `giftCards` stay empty until those features exist.

## Endpoints in open pull request #1 (not on main yet)

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| POST | `/surprises/{id}/messages` | Login | Owner adds a message |
| POST | `/surprises/{id}/invites` | Login | Owner makes an invite link for friends |
| POST | `/contribute/{token}/messages` | Public | An invited friend adds a message |

Message body (both message endpoints):

| Field | Required | Rule |
| --- | --- | --- |
| `authorName` | yes | 1–60 characters |
| `text` | yes | 1–1000 characters |
| `hidden` | no | `true`/`false`, default `false` |
| `unlockAt` | no | ISO date-time; the text stays empty on the open page until then |

- **Owner message:** returns `201` with the message (`id`, `surpriseId`, `authorName`, `text`,
  `hidden`, `unlockAt`, `createdAt`).
- **Invite:** no body. Returns `201 {"link": "https://<site>/contribute/<token>", "expiresAt": "..."}`.
  Valid for 30 days. Like share links, the link exists only in this answer.
- **Friend message:** returns `201 {"id": "..."}` and nothing about the surprise. `404` for a
  bad, expired or cancelled invite; `400` once delivery time has passed.
- Max 50 messages per surprise. No new messages for delivered or cancelled surprises.
- After delivery time, the open page returns them as
  `messages: [{ "id", "authorName", "text", "hidden", "unlockAt" }]`.

## Not built yet

- Photo upload (planned: ask for a temporary upload link, then upload the file straight to S3)
- Gift cards
- Scheduled delivery (email/SMS at `deliverAt`, status changes to `scheduled` / `delivered`)

## Notes for connecting the website

- **Messages and photos are separate from the surprise.** The create form keeps one message and
  the photos inside the draft. With the backend it becomes several calls: create the surprise,
  then add the message (`POST /surprises/{id}/messages`), then photos once that endpoint exists.
- **The share link is a separate step** after creating: `POST /surprises/{id}/share-link`.
- Validate on the website with the same rules from `@surpriseme/shared`
  (`createSurpriseSchema`, `updateSurpriseSchema`, `addMessageSchema`) to show errors early.
  The backend checks again anyway.

## Known issues

- `PATCH /surprises/{id}`: for a delivered/cancelled surprise or an empty body, the error message
  is currently lost (the code returns the error instead of throwing it), and a new `deliverAt` in
  the past is accepted. Reported on PR #1.
