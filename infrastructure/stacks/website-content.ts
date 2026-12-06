import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { AssetHashType, DockerImage } from "aws-cdk-lib";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import type { AuthStack } from "./auth";
import type { WebsiteStack } from "./website";

const frontend = resolve(__dirname, "../../frontend");

export class WebsiteContentStack extends Construct {
  constructor(scope: Construct, id: string, website: WebsiteStack, auth: AuthStack, apiBaseUrl: string, emailDeliveryEnabled = false) {
    super(scope, id);

    new BucketDeployment(this, "PublishFrontend", {
      sources: [
        Source.asset(frontend, {
          assetHashType: AssetHashType.OUTPUT,
          bundling: {
            image: DockerImage.fromRegistry("node:24"),
            local: {
              tryBundle(outputDir) {
                const vite = require.resolve("vite/package.json", { paths: [frontend] });
                execFileSync(process.execPath, [
                  resolve(dirname(vite), "bin/vite.js"),
                  "build", "--mode", "cdk", "--outDir", outputDir, "--emptyOutDir",
                ], { cwd: frontend, stdio: "inherit" });
                return true;
              },
            },
          },
        }),
        Source.jsonData("config.json", {
          authority: auth.userPool.userPoolProviderUrl,
          clientId: auth.client.userPoolClientId,
          domain: auth.loginUrl,
          apiBaseUrl,
          emailDeliveryEnabled,
        }),
      ],
      destinationBucket: website.bucket,
      distribution: website.distribution,
      distributionPaths: ["/*"],
    });
  }
}
