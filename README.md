## Local development

### Connect to AWS Services Locally

To test SurpriseMe locally, AWS reesources used in the app need to be configured in settings through your own frontend/.env file, which will be ignored by git. Create the file using the existing example: 

```bash
cp frontend/.env.example frontend/.env
```

The variable values must be retrieved from an existing AWS deployment of SurpriseMe. See section 'Deploy the hosted app on AWS'.

In AWS CloudFormation, open **SurpriseMeStack → Outputs** and copy the values of the following output keys into their corresponding variables in `frontend/.env`:

| SurpriseMeStack output key | Variable in `frontend/.env` |
| --- | --- |
| `CognitoAuthority` | `VITE_COGNITO_AUTHORITY` |
| `CognitoClientId` | `VITE_COGNITO_CLIENT_ID` |
| `CognitoDomain` | `VITE_COGNITO_DOMAIN` |
| `ApiUrl` | `VITE_API_BASE_URL` |


Use Node.js 22.12+ (22.x), 24.x, or 26+ to match the test tooling's supported versions.
From the project root:

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Vite reloads the page when you edit `frontend/src/`.
Sign-in and the API need the `frontend/.env` values above; without them the pages load but can't sign in or save.

```sh
npm run typecheck
npm test
npm run build
npm run preview --workspace frontend
```

The frontend production output is `frontend/dist/`. The preview command serves
that build locally


## Deploy the hosted app on AWS

Before the first deployment in each AWS
account and region, run `npm run cdk -- bootstrap` once.

```bash
npm run cdk -- deploy SurpriseMeStack -c website=true
```

### Open the website

After all stacks finish deploying, go to **CloudFormation → Stacks → SurpriseMeStack → Outputs** in the same AWS account and region. Open the **`SiteUrl`** value in your browser.

### Clean up resources
```
npm run cdk -- destroy SurpriseMeStack -c website=true
```

## Scheduled email delivery

Email delivery is optional. Verify a sender address in Amazon SES in the same AWS account and region as the app. If the account is in the SES sandbox, verify the recipient address too. You can use your own verified address for both when testing.

For GitHub Actions, add the repository variable `SURPRISEME_SENDER_EMAIL` with the verified sender address before merging. For a manual hosted deployment, set that same variable in CloudShell:

```bash
SURPRISEME_SENDER_EMAIL='you@example.com' npm run cdk -- deploy SurpriseMeStack -c website=true -o "$(mktemp -d /tmp/surpriseme-cdk.XXXXXX)"
```

Keep the variable set for later deployments that should retain email delivery. Create a new surprise with your verified address and a reveal time a few minutes ahead. Create another surprise with the email field blank. Only the first should send an email. Editing the reveal time reschedules delivery. Clearing the address or cancelling the surprise removes the pending schedule. Existing surprises are scheduled when their delivery time or email is changed after the feature is enabled.

Emailed links use the same public reveal API and can coexist with manually generated links. The recipient frontend must support `/open/{token}` for the emailed link to display the surprise.

## Documentation

- [docs/api.md](docs/api.md): every endpoint, what it expects and returns
- [docs/architecture.md](docs/architecture.md): how the AWS pieces fit together, the database layout, security decisions

## Project structure

Each top-level folder has ONE job. Code you write goes inside each folder's `src/`
(short for "source"). Files next to `src/` (like `package.json`) are settings.

```
surpriseme/
├── package.json          # Root "main": install, build, test commands for everything
├── tsconfig.base.json    # TypeScript settings shared by all folders
├── .gitignore            # Files Git must never save (.env, node_modules, dist)
├── .env.example          # Fake example settings. Copy to .env locally. Never commit .env
├── README.md             # You are here
│
├── shared/               # THE CONTRACT: used by both frontend and backend
│   └── src/
│       ├── constants.ts  # Event types, limits (max photo size, message length)
│       ├── types.ts      # Shape of our data: Surprise, Message, GiftCard, Invite
│       ├── validation.ts # Input rules (zod). Backend checks every request with these
│       └── index.ts      # Exports everything above in one place
│
├── backend/              # SERVER LOGIC (AWS Lambda)
│   └── src/
│       ├── functions/    # Endpoints. One folder per feature, one file per endpoint
│       │   ├── surprises/    # create, list, get, update, delete a surprise
│       │   ├── messages/     # add a message
│       │   ├── invites/      # create a contributor invite link
│       │   ├── media/        # get a temporary upload link for photos
│       │   ├── gift-cards/   # add / remove an already-purchased gift card
│       │   ├── open/         # public recipient view (time-gated)
│       │   └── delivery/     # runs at the scheduled time, sends notifications
│       ├── database/     # The ONLY code that reads/writes DynamoDB
│       ├── services/     # Talks to outside services: email (SES), SMS (SNS),
│       │                 # scheduler (EventBridge), S3 links, encryption (KMS)
│       └── utils/        # Small helpers: logger, errors, tokens, time-gate, auth
│
├── frontend/             # WHAT USERS SEE (React + Vite)
│   └── src/
│       ├── pages/        # One file per screen (login, dashboard, create, open...)
│       ├── components/   # Reusable pieces (button, photo uploader, countdown)
│       ├── templates/    # One folder per event type (birthday, anniversary...)
│       ├── api/          # All calls to the backend live here, nowhere else
│       ├── hooks/        # Reusable screen logic (use-auth, use-surprise)
│       └── styles/       # theme.css: colors, fonts, spacing
│
├── infrastructure/       # AWS SETUP AS CODE (CDK)
│   ├── bin/app.ts        # Entry point: starts the deployment
│   ├── cdk.json          # Tells CDK how to run the app
│   └── stacks/           # One file per group of AWS resources
│                         # (database, storage, auth, api, website, scheduler)
│
├── scripts/              # Helper scripts: smoke test, demo data
├── docs/                 # aws-services.md, API list, architecture diagram
└── .github/workflows/    # Automatic tests and deployment

```
