// The CDK app: one account stack, and one game stack per stage.
//
//   npx cdk deploy LaGrande-account -c alertEmail=you@example.com   (once, by hand)
//   npx cdk deploy LaGrande-dev                                       (try things)
//   npx cdk deploy LaGrande-prod                                      (GitHub Actions)
//
// The account and region come from your AWS profile (AWS_PROFILE).
import { existsSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { App, Tags } from "aws-cdk-lib";
import { AccountStack } from "../lib/account-stack.js";
import { GameStack } from "../lib/game-stack.js";

const app = new App();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION };
const alertEmail: string | undefined = app.node.tryGetContext("alertEmail") || process.env.LAGRANDE_ALERT_EMAIL || undefined;

new AccountStack(app, "LaGrande-account", {
  env,
  githubRepo: app.node.getContext("githubRepo"),
  githubOwnerId: app.node.getContext("githubOwnerId"),
  githubRepoId: app.node.getContext("githubRepoId"),
  githubBranch: app.node.getContext("githubBranch"),
  monthlyBudgetUsd: Number(app.node.getContext("monthlyBudgetUsd")),
  alertEmail,
});

// The game stacks package the built Lambda and client: without them, only the
// account stack can be deployed.
const lambdaBuilt = existsSync(path.join(root, "target/lambda/lagrande-lambda/bootstrap.zip"));
const clientBuilt = existsSync(path.join(root, "client/dist/index.html"));
if (lambdaBuilt && clientBuilt) {
  for (const stage of ["dev", "prod"] as const) {
    const prod = stage === "prod";
    new GameStack(app, `LaGrande-${stage}`, {
      env, stage, root,
      alertEmail: prod ? alertEmail : undefined,
      // The harness takes messages from the live site only.
      feedbackUrl: prod ? app.node.tryGetContext("feedbackUrl") : undefined,
    });
  }
} else {
  console.warn(
    `Game stacks skipped: build ${[!lambdaBuilt && "the Lambda (npm run build:lambda)", !clientBuilt && "the client (npm run build:client)"]
      .filter(Boolean)
      .join(" and ")} first.`,
  );
}

// Every resource is tagged, so Cost Explorer can show what the game costs.
Tags.of(app).add("project", "lagrande");
