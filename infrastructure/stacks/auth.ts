import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CfnOutput, CustomResource, Duration, RemovalPolicy, NestedStack } from "aws-cdk-lib";
import { ManagedLoginVersion, OAuthScope, UserPool } from "aws-cdk-lib/aws-cognito";
import type { UserPoolClient } from "aws-cdk-lib/aws-cognito";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Code, Function, Runtime } from "aws-cdk-lib/aws-lambda";
import { Provider } from "aws-cdk-lib/custom-resources";
import type { Construct } from "constructs";

export class AuthStack extends NestedStack {
  readonly userPool: UserPool;
  readonly client: UserPoolClient;
  readonly loginUrl: string;

  constructor(scope: Construct, id: string, siteOrigin: string) {
    super(scope, id);

    this.userPool = new UserPool(this, "Users", {
      userPoolName: "surpriseme-users",
      signInAliases: { email: true },
      selfSignUpEnabled: true,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    this.client = this.userPool.addClient("BrowserClient", {
      generateSecret: false,
      preventUserExistenceErrors: true,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [OAuthScope.OPENID, OAuthScope.EMAIL, OAuthScope.PROFILE],
        callbackUrls: [...new Set([
            `${siteOrigin}/auth/callback`,
            "http://localhost:5173/auth/callback",
        ])],
        logoutUrls: [...new Set([
            `${siteOrigin}/`,
            "http://localhost:5173/",
        ])],
      },
    });
    const domain = this.userPool.addDomain("Login", {
      managedLoginVersion: ManagedLoginVersion.CLASSIC_HOSTED_UI,
      cognitoDomain: { domainPrefix: `surpriseme-${this.account}` },
    });
    this.loginUrl = domain.baseUrl();

    const brandingDir = resolve(__dirname, "../branding");
    const brandingHandler = new Function(this, "BrandingHandler", {
      runtime: Runtime.NODEJS_24_X,
      handler: "index.handler",
      code: Code.fromInline(readFileSync(resolve(brandingDir, "handler.cjs"), "utf8")),
      timeout: Duration.seconds(30),
    });
    brandingHandler.addToRolePolicy(new PolicyStatement({
      actions: ["cognito-idp:SetUICustomization"],
      resources: [this.userPool.userPoolArn],
    }));
    const provider = new Provider(this, "BrandingProvider", { onEventHandler: brandingHandler });
    const branding = new CustomResource(this, "LoginBranding", {
      serviceToken: provider.serviceToken,
      properties: {
        UserPoolId: this.userPool.userPoolId,
        ClientId: this.client.userPoolClientId,
        CSS: readFileSync(resolve(brandingDir, "login.css"), "utf8"),
        LogoBase64: readFileSync(resolve(brandingDir, "logo.png")).toString("base64"),
      },
    });
    // Cognito requires the hosted domain to exist before accepting branding.
    branding.node.addDependency(domain);

    new CfnOutput(this, "CognitoAuthority", {
      value: this.userPool.userPoolProviderUrl,
    });
    new CfnOutput(this, "CognitoClientId", {
      value: this.client.userPoolClientId,
    });
    new CfnOutput(this, "CognitoDomain", { value: this.loginUrl });
  }
}
