import { App } from "aws-cdk-lib";
import { ApiStack } from "../stacks/api";
import { AuthStack } from "../stacks/auth";
import { DatabaseStack } from "../stacks/database";

const app = new App();
const siteOrigin = new URL(
  app.node.tryGetContext("siteUrl") ?? "http://localhost:5173",
).origin;

const auth = new AuthStack(app, "SurpriseMeAuth", siteOrigin);
const database = new DatabaseStack(app, "SurpriseMeDatabase");
new ApiStack(app, "SurpriseMeApi", auth, siteOrigin);