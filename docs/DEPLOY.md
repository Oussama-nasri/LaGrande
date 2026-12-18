# Deploying La Grande to AWS

This guide puts the game online with play with friends, on your own AWS
account. Each step says what it creates and why, so it doubles as a tour of
how a small production system is put together on AWS.

## What gets built

```
                     ┌──────────── LaGrande-prod (and LaGrande-dev) ─────────────┐
 browser ──HTTPS──▶  │ CloudFront ──▶ S3 bucket (private): the game + config.json│
    │                │                                                           │
    └──WebSocket──▶  │ API Gateway (WebSocket API, stage "live")                 │
                     │     │ $connect / $disconnect / every message              │
                     │     ▼                                                     │
                     │ Lambda "GameServer" (Rust, arm64) ──▶ DynamoDB "Rooms"    │
                     │     └── replies to each player through API Gateway        │
                     │ CloudWatch logs (2 weeks) and alarms ──▶ SNS email        │
                     └───────────────────────────────────────────────────────────┘
                     ┌──────────── LaGrande-account (once) ──────────────────────┐
                     │ AWS Budget (email alerts) · GitHub OIDC deploy role       │
                     └───────────────────────────────────────────────────────────┘
```

| Piece | Service | Why this one |
|---|---|---|
| The web client | **S3 + CloudFront** | Static files from a CDN, HTTPS included. The bucket stays private; CloudFront reads it through Origin Access Control. |
| Live connections | **API Gateway WebSocket API** | AWS holds the sockets open and calls the server only when a message arrives. Nothing runs, and nothing is billed, while nobody plays. |
| Game server | **Lambda**, Rust on Graviton (arm64) | The same room code as the local server (`crates/server`). Starts in milliseconds; arm64 is about 20% cheaper than x86. |
| Rooms | **DynamoDB**, on demand | One table: rooms and connections, each with a TTL so old ones delete themselves. A conditional write stops two simultaneous moves from overwriting each other. |
| Infrastructure | **AWS CDK** (`infra/`, TypeScript) | Everything above is code: reviewable, repeatable, and removable with one command. |
| Deployment | **GitHub Actions + OIDC** | A push to `master` tests and deploys. GitHub proves who it is with a short-lived token; no AWS key is stored anywhere. |
| Guard rails | **AWS Budgets, CloudWatch alarms** | An email before spending or errors get out of hand. |

**Cost**, with about 20 people playing a few hours a day: around **$1 to $4 a
month** (mostly API Gateway messages), and close to **$0 when idle**. Lambda,
DynamoDB, S3 and CloudFront stay inside AWS's free allowances at this size.
The same setup carries thousands of players without changes; only the bill grows.

---

## 1. An AWS account, made safe

1. Sign up at [aws.amazon.com](https://aws.amazon.com). You need a card; nothing
   here costs much, and step 5 sets an alert.
2. Protect the login you use with **MFA** (a code from an app on your phone).
   Where that is depends on the kind of account:
   - **An AWS Project** (you manage it at `settings.aws.com`, and the console's
     top-right menu has *Projects* and *Team*): you sign in with your email, so
     MFA belongs to that login, under **Profile**. There is no root login to
     protect and no IAM user to create.
   - **A classic account** (you sign in as *root user*): turn on MFA for root
     under **Security credentials**, then create an IAM user for yourself with
     **AdministratorAccess** and **SignInLocalDevelopmentAccess**, with MFA too.
     From then on, use root for billing only.

*Why:* this login can do anything in the account. A password alone is not
enough to guard it.

Leave **IAM Identity Center** and **AWS Organizations** alone unless you need
them: turning them on in a new account on the Free Plan creates an organization,
which ends the free credits.

## 2. The command line tools

Install the AWS CLI (2.32 or later), then open a new terminal:

```powershell
winget install Amazon.AWSCLI
```

Sign in. It opens the browser, where you choose your console session, and asks
for a region:

```powershell
aws login --profile lagrande
```

**Region:** pick one close to your players. `us-east-2` (Ohio) suits North
America, `eu-west-3` (Paris) suits Europe and North Africa. Everything in this
guide goes there.

*Why this way:* the credentials last minutes and renew themselves for up to 12
hours, so no key is stored on this PC. Run the same command again when they
expire. In each new terminal, choose the profile:

```powershell
$env:AWS_PROFILE = "lagrande"
```

Check it works: this prints your account number.

```powershell
aws sts get-caller-identity
```

You also need **Docker Desktop** running: it builds the Rust server for
Linux on this PC.

## 3. Check the Lambda limit

New accounts sometimes start with a limit of **10** Lambda functions running at
once instead of the usual 1,000. Open **Service Quotas → AWS Lambda →
Concurrent executions**. If it shows 10, request 1000 (free, usually granted
within a day). Ten is enough to test with friends, not for a launch.

## 4. Bootstrap CDK (once per account and region)

```powershell
cd infra; npm install
```
```powershell
npx cdk bootstrap
```

*What it does:* creates a stack named `CDKToolkit`: an S3 bucket and an ECR
repository for deployment files, and the IAM roles CloudFormation uses to
deploy. Every later deployment, yours or GitHub's, goes through these roles.

## 5. The account stack: budget and the GitHub role

Use your own email, where the alerts should go:

```powershell
npx cdk deploy LaGrande-account -c alertEmail=you@example.com
```

*What it creates:*
- A monthly **budget** of $10 (change `monthlyBudgetUsd` in `infra/cdk.json`).
  It emails at 50% and 100% of actual spending, and when the forecast passes 100%.
- An **OpenID Connect provider** for GitHub and a role, `lagrande-github-deploy`,
  that only workflows of this repository on `master` can assume, for at most an
  hour. The role itself can only hand the work to CDK's bootstrap roles.

Two things to know:
- **Always pass the email** when you deploy this stack again. Without it, the
  code describes no budget, and CloudFormation deletes the one you have.
- The role trusts GitHub's **permanent numbers** for the owner and the
  repository (`githubOwnerId` and `githubRepoId` in `infra/cdk.json`), as
  repositories created since the summer of 2026 name themselves with them. In a
  fork, take yours from `https://api.github.com/repos/OWNER/NAME` (`owner.id`
  and `id`). An older repository still uses plain names: change `subject` in
  `infra/lib/account-stack.ts` to `repo:OWNER/NAME:ref:refs/heads/master`.

Keep the `DeployRoleArn` it prints; step 8 needs it.

## 6. Build

Builds the Lambda (in Docker) and the web client (`client/dist`):

```powershell
npm run build
```

## 7. Deploy the dev stage

```powershell
npx cdk deploy LaGrande-dev
```

CDK shows the security changes (IAM roles and policies) and asks before going
ahead: read them, and you will see exactly what each piece is allowed to do.
The first deployment takes several minutes, mostly CloudFront.

It ends by printing:
- `SiteUrl`: the game. Open it, choose **Play with friends**, and send the
  invite link to a friend or open it on your phone.
- `ServerUrl`: the WebSocket address. The deployment also writes it into the
  site's `config.json`, which is how the game finds its server.

To run your local client against the AWS backend (the dev stage accepts
`localhost:5173`), set the address before `npm run dev` in `client/`:

```powershell
$env:VITE_SERVER_URL = "wss://...amazonaws.com/live"
```

## 8. Let GitHub deploy prod

In the repository on GitHub: **Settings → Secrets and variables → Actions →
Variables**, add:

| Variable | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | the `DeployRoleArn` from step 5 |
| `AWS_REGION` | your region, such as `us-east-2` |

For emails when prod has errors, open the **Secrets** tab of the same page and
add `LAGRANDE_ALERT_EMAIL` with your address (a secret, so it never shows in the
logs of a public repository). AWS sends one email to confirm it: click its link,
or no alarm will arrive. Without the secret, prod has no alarms.

The first time, start it by hand: **Actions → Test and deploy → Run workflow**.

From then on, every push to `master` runs `.github/workflows/deploy.yml`:
1. **test**: the engine, room and WASM tests, then the client build.
2. **lambda**: the server's tests, then its arm64 build.
3. **deploy**: `cdk deploy LaGrande-prod`, with credentials from OIDC. The run's
   summary shows the site's address.

Pull requests run the tests only. **Run workflow**
deploys by hand, to prod or dev.

## 9. Looking at it running

- **Logs:** CloudWatch → Log groups → the one named `GameServerLogs`. Each event
  is a line; errors stand out.
- **Rooms:** DynamoDB → Tables → `Rooms` → Explore items. Open a room while you
  play: `ROOM#K7QX2` holds the room as JSON, and `CONN#...` items map each
  connection to its seat.
- **Alarms:** CloudWatch → Alarms (prod, when an email was given): server errors
  and throttling.
- **Cost:** Billing → Cost Explorer. Activate the `project` cost allocation tag
  once (Billing → Cost allocation tags) and filter on `project = lagrande`.

## 10. Removing a stage

Everything in a game stack is deleted, the bucket and the table included:

```powershell
npx cdk destroy LaGrande-dev
```

## Later

- **Your own domain:** Route 53 for the domain, a certificate from ACM
  (in `us-east-1` for CloudFront), then the domain on the distribution and on
  the WebSocket API.
- **Accounts and stats in the cloud:** Cognito user pools (free up to 10,000
  monthly users), and a second DynamoDB table.
- **AWS WAF** in front of CloudFront, once the game is public enough to attract
  abuse (about $5 a month and up).
- **Separate accounts** for dev and prod under AWS Organizations, the usual next
  step in a company.
