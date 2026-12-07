# SurpriseMe architecture

SurpriseMe is a React website plus a serverless backend on AWS, all deployed as one CDK stack
(`SurpriseMeStack`, code in `infrastructure/`). There are no servers to run: AWS starts each
backend function only when a request arrives.

## The big picture

```mermaid
flowchart LR
    user(["Browser: creator, friend or recipient"])

    subgraph web ["Website"]
        cf["CloudFront (HTTPS)"]
        site[("S3: website files + config.json")]
    end

    cognito["Cognito: sign-up and sign-in"]

    subgraph backend ["Backend"]
        api["API Gateway HTTP API: login check, rate limit"]
        fns["12 Lambda functions, one per route"]
    end

    db[("DynamoDB: one table + GSI1, GSI2")]
    photos[("S3: photos, private")]

    subgraph delivery ["Reveal email"]
        schedfn["Schedule function"]
        sched["EventBridge Scheduler"]
        deliver["Send function"]
    end
    ses["SES: email"]

    user -->|"loads the app"| cf
    cf --> site
    user -->|"signs in"| cognito
    user -->|"JSON + login token"| api
    api -.->|"checks the token"| cognito
    api --> fns
    fns --> db
    fns -->|"upload links, file checks"| photos
    user -->|"uploads the photo with a 5-minute link"| photos

    db -->|"every surprise change"| schedfn
    schedfn -->|"one schedule per surprise"| sched
    sched -->|"at deliverAt"| deliver
    deliver --> db
    deliver --> ses
    ses -->|"email with private link"| user
```

## The pieces

| Piece | AWS service | Code | Job |
| --- | --- | --- | --- |
| Website | CloudFront + S3 | `frontend/`, `infrastructure/stacks/website*.ts` | Serves the React app over HTTPS. Unknown paths return `index.html`, so page addresses like `/dashboard` work |
| Login | Cognito | `infrastructure/stacks/auth.ts`, `frontend/src/auth/` | Sign-up, sign-in and the branded login page. The browser keeps the session in session storage |
| API | API Gateway (HTTP API) | `infrastructure/stacks/api.ts` | One route per endpoint. Checks the Cognito token on every route except the two public ones. 15 requests/second per route |
| Backend logic | Lambda (Node.js 24) | `backend/src/functions/` | One function per route. See [api.md](api.md) |
| Database | DynamoDB | `infrastructure/stacks/database.ts`, `backend/src/database/` | Surprises, messages and invites in one table. Only `backend/src/database/` reads or writes it |
| Photos | S3 | `infrastructure/stacks/storage.ts`, `backend/src/functions/media/` | Private bucket. Browsers upload with a short-lived signed link, never through the backend |
| Reveal email | DynamoDB Streams + EventBridge Scheduler + Lambda + SES | `backend/src/functions/delivery/`, `infrastructure/stacks/delivery.ts` | Watches surprise changes and keeps one timed schedule per surprise. At the reveal it sends one email with a private link |
| Shared rules | – | `shared/` | Types, limits and input rules used by both the website and the backend |
| Occasion templates | – | `frontend/src/templates/` | Colors, headline, animation and sound for each of the 11 occasions |
| Deploy pipeline | GitHub Actions | `.github/workflows/` | Every push to `main`: build, all tests, CDK check, then deploy to AWS. Other branches and pull requests: the checks only |

Each Lambda gets only the access it needs: read the table always, write only if its route changes
data, and photo access only for the two photo routes. Settings come from environment variables:
`TABLE_NAME`, `SITE_URL`, `PHOTO_BUCKET_NAME`.

## The database table

Everything lives in one DynamoDB table. Each item type uses the keys differently:

| Item | `PK` | `SK` | `GSI1PK` / `GSI1SK` | `GSI2PK` / `GSI2SK` |
| --- | --- | --- | --- | --- |
| Surprise | `SURPRISE#<id>` | `META` | `OWNER#<ownerId>` / `SURPRISE#<createdAt>` | `SHARE#<token hash>` / `SURPRISE#<id>` (once a share link exists) |
| Message | `SURPRISE#<id>` | `MSG#<createdAt>#<messageId>` | – | – |
| Invite | `SURPRISE#<id>` | `INVITE#<token hash>` | – | `INVITE#<token hash>` / `SURPRISE#<id>` |
| Email claim | `SURPRISE#<id>` | `EMAIL#<deliverAt>` | – | – |
| Email link | `EMAIL_LINK#<token hash>` | `LINK` | – | – |

- **GSI1** answers "list my surprises" (dashboard).
- **GSI2** answers "which surprise or invite belongs to this link?" from the hash of a link token.
- Messages share the surprise's `PK`, so all messages of a surprise come back in one query, oldest first.
- The email claim exists once per surprise and delivery time, so a retry can never send a second email.
  The email link points from the emailed token's hash to the surprise.

## Main flow: create, share, open

```mermaid
sequenceDiagram
    actor C as Creator
    participant W as Website
    participant A as API + Lambda
    participant D as DynamoDB
    actor R as Recipient

    C->>W: Fill in the create form
    W->>A: POST /surprises (with login token)
    A->>D: Save surprise (status draft)
    C->>W: Get the private link
    W->>A: POST /surprises/{id}/share-link
    A->>D: Save only the HASH of a new random token
    A-->>W: Link with the real token (shown once)
    C->>R: Sends the link
    R->>A: GET /open/{token} (no login)
    A->>D: Find the surprise by the token's hash
    alt before deliverAt
        A-->>R: Countdown only
    else at or after deliverAt
        A-->>R: Title, messages, reveal style
    end
```

Friends work the same way with an invite link: `POST /surprises/{id}/invites` makes the link,
and `POST /contribute/{token}/messages` lets them add a message without an account.

## Security decisions

- **Links are secrets.** Share and invite links hold 32 random bytes. The database stores only
  their SHA-256 hash, so a database leak doesn't reveal working links.
- **The server decides the reveal.** Before `deliverAt`, `/open` returns only the countdown, so the
  website can't be tricked into showing more.
- **"Not yours" looks like "doesn't exist".** Both answer `404`, so strangers can't probe for surprises.
- **Friends learn nothing.** The contribute endpoint answers with a message id only.
- **No private data in logs.** The backend logger hides codes, tokens, emails, phone numbers and
  message text, even if logged by mistake.
- **Photos stay private.** The bucket blocks public access. Upload links last 5 minutes, are tied to
  one file type and size, and can't overwrite a file. The server checks the file again before attaching it.
- **The reveal email is private too.** Its link is a separate random token stored only as a hash, and the
  recipient's address never leaves the database (the schedule holds only the surprise id).
- **Rate limits** on every route (15 requests/second, bursts of 30) slow down abuse of the public links.

## Testing

- `npm test` runs all tests (shared, backend, website). They need no AWS: DynamoDB, S3 and the
  login are replaced by fakes, so tests are fast and free.
- `.github/workflows/check.yml` runs the build, all tests and a CDK check for every branch push and
  pull request. `.github/workflows/deploy.yml` runs the same checks on every push to `main`, then
  deploys to AWS. **A push to `main` goes live**; a failing test stops the deploy.
- Deploying and trying the real thing: see "Deploy the hosted app on AWS" in the README.
