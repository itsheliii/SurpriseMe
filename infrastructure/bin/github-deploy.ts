import { App } from "aws-cdk-lib";
import { GitHubDeployStack } from "../stacks/github-deploy";

const app = new App();

new GitHubDeployStack(app, "SurpriseMeGitHubDeploySetup", {
  env: { region: "us-east-1" },
});
