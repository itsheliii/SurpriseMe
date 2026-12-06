import { App, CfnOutput, Stack } from "aws-cdk-lib";
import { ApiStack } from "../stacks/api";
import { AuthStack } from "../stacks/auth";
import { Delivery } from "../stacks/delivery";
import { DatabaseStack } from "../stacks/database";
import { StorageStack } from "../stacks/storage";
import { WebsiteStack } from "../stacks/website";
import { WebsiteContentStack } from "../stacks/website-content";

const app = new App();
const root = new Stack(app, "SurpriseMeStack");

const website = app.node.tryGetContext("website") === "true"
  ? new WebsiteStack(root, "Website")
  : undefined;
const siteOrigin = website?.siteUrl ?? new URL(
  app.node.tryGetContext("siteUrl") ?? "http://localhost:5173",
).origin;

const auth = new AuthStack(root, "Auth", siteOrigin);
const senderEmail = process.env.SURPRISEME_SENDER_EMAIL?.trim();
const database = new DatabaseStack(root, "Database", Boolean(senderEmail));
const storage = new StorageStack(root, "Storage", siteOrigin);
const api = new ApiStack(root, "Api", auth, database.table, siteOrigin, storage.photoBucket);

if (senderEmail) {
  new Delivery(root, "Delivery", database.table, siteOrigin, senderEmail);
}

new CfnOutput(root, "CognitoAuthority", { value: auth.userPool.userPoolProviderUrl });
new CfnOutput(root, "CognitoClientId", { value: auth.client.userPoolClientId });
new CfnOutput(root, "CognitoDomain", { value: auth.loginUrl });
new CfnOutput(root, "ApiUrl", { value: api.apiUrl });
new CfnOutput(root, "PhotoBucketName", { value: storage.photoBucket.bucketName });

if (website) {
  new WebsiteContentStack(root, "WebsiteContent", website, auth, api.apiUrl, Boolean(senderEmail));
  new CfnOutput(root, "SiteUrl", { value: website.siteUrl });
}
