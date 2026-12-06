import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import { CfnRole } from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";

export class GitHubDeployStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const iamArn = `arn:${this.partition}:iam::${this.account}`;
    const bootstrapRoleArns = ["deploy", "file-publishing", "lookup"].map(
      kind => `${iamArn}:role/cdk-hnb659fds-${kind}-role-${this.account}-${this.region}`,
    );

    const role = new CfnRole(this, "GitHubDeployRole", {
      roleName: "SurpriseMeGitHubDeploy",
      assumeRolePolicyDocument: {
        Version: "2012-10-17",
        Statement: [{
          Effect: "Allow",
          Principal: {
            Federated: `${iamArn}:oidc-provider/token.actions.githubusercontent.com`,
          },
          Action: "sts:AssumeRoleWithWebIdentity",
          Condition: {
            StringEquals: {
              "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
              "token.actions.githubusercontent.com:sub":
                "repo:itsheliii@181592201/SurpriseMe@1454753668:ref:refs/heads/main",
            },
          },
        }],
      },
      policies: [{
        policyName: "AssumeCdkBootstrapRoles",
        policyDocument: {
          Version: "2012-10-17",
          Statement: [{
            Effect: "Allow",
            Action: "sts:AssumeRole",
            Resource: bootstrapRoleArns,
          }],
        },
      }],
    });

    new CfnOutput(this, "GitHubDeployRoleArn", { value: role.attrArn });
  }
}
