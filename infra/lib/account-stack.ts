// Things that exist once per AWS account, deployed by hand once:
// - a monthly budget that emails before spending gets out of hand;
// - the role GitHub Actions assumes to deploy, through OpenID Connect, so no
//   AWS key is ever stored in GitHub.
import { CfnOutput, Duration, Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as iam from "aws-cdk-lib/aws-iam";

export interface AccountStackProps extends StackProps {
  /** "owner/name" on GitHub. */
  githubRepo: string;
  /** GitHub's permanent numbers for the owner and the repository (api.github.com/repos/owner/name). */
  githubOwnerId: string;
  githubRepoId: string;
  /** The only branch allowed to deploy. */
  githubBranch: string;
  /** Budget emails go here. No email, no budget. */
  alertEmail?: string;
  monthlyBudgetUsd: number;
}

export class AccountStack extends Stack {
  constructor(scope: Construct, id: string, props: AccountStackProps) {
    super(scope, id, props);

    // GitHub's token issuer, trusted for this account.
    const github = new iam.CfnOIDCProvider(this, "GitHubOidc", {
      url: "https://token.actions.githubusercontent.com",
      clientIdList: ["sts.amazonaws.com"],
    });

    // Only workflows of this repository, running on the deploy branch, may
    // assume the role, and only for an hour. Repositories created since the
    // summer of 2026 name themselves with their permanent ids, so nobody who
    // takes over a freed name can pass for this one.
    const [owner, repo] = props.githubRepo.split("/");
    const subject = `repo:${owner}@${props.githubOwnerId}/${repo}@${props.githubRepoId}:ref:refs/heads/${props.githubBranch}`;
    const role = new iam.Role(this, "DeployRole", {
      roleName: "lagrande-github-deploy",
      description: "Assumed by GitHub Actions to deploy La Grande",
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(github.attrArn, {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": subject,
        },
      }),
    });
    // The role itself can do almost nothing: it may only assume the roles
    // `cdk bootstrap` created, which carry out the deployment. That keeps
    // what CI can touch to what CDK deploys.
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ["sts:AssumeRole"],
        resources: [`arn:aws:iam::${this.account}:role/cdk-*`],
      }),
    );

    if (props.alertEmail) {
      const email = (threshold: number, type: "ACTUAL" | "FORECASTED") => ({
        notification: { notificationType: type, comparisonOperator: "GREATER_THAN", threshold, thresholdType: "PERCENTAGE" },
        subscribers: [{ subscriptionType: "EMAIL", address: props.alertEmail! }],
      });
      new budgets.CfnBudget(this, "MonthlyBudget", {
        budget: {
          budgetName: "lagrande-monthly",
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount: props.monthlyBudgetUsd, unit: "USD" },
        },
        notificationsWithSubscribers: [email(50, "ACTUAL"), email(100, "ACTUAL"), email(100, "FORECASTED")],
      });
    }

    new CfnOutput(this, "DeployRoleArn", {
      value: role.roleArn,
      description: "Set as the AWS_DEPLOY_ROLE_ARN variable of the GitHub repository",
    });
  }
}
