import { App } from "aws-cdk-lib";
import { ApiStack } from "../stacks/api";
import { AuthStack } from "../stacks/auth";
import { DatabaseStack } from "../stacks/database";
import { StorageStack } from "../stacks/storage";
import { WebsiteStack } from "../stacks/website";
import { WebsiteContentStack } from "../stacks/website-content";

const app = new App();
const website = app.node.tryGetContext("website") === "true"
  ? new WebsiteStack(app, "SurpriseMeWebsite")
  : undefined;
const siteOrigin = website?.siteUrl ?? new URL(
  app.node.tryGetContext("siteUrl") ?? "http://localhost:5173",
).origin;

const auth = new AuthStack(app, "SurpriseMeAuth", siteOrigin);
const database = new DatabaseStack(app, "SurpriseMeDatabase");
const storage = new StorageStack(app, "SurpriseMeStorage", siteOrigin);

const api = new ApiStack(app, "SurpriseMeApi", auth, database.table, siteOrigin, storage.photoBucket);
if (website) {
  new WebsiteContentStack(app, "SurpriseMeWebsiteContent", website, auth, api.apiUrl);
}
