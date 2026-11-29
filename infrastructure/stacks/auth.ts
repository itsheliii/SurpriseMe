import { CfnOutput, RemovalPolicy, Stack } from "aws-cdk-lib";
import { OAuthScope, UserPool } from "aws-cdk-lib/aws-cognito";
import type { UserPoolClient } from "aws-cdk-lib/aws-cognito";
import type { Construct } from "constructs";

export class AuthStack extends Stack {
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
      cognitoDomain: { domainPrefix: `surpriseme-${this.account}` },
    });
    this.loginUrl = domain.baseUrl();

    new CfnOutput(this, "CognitoAuthority", {
      value: this.userPool.userPoolProviderUrl,
    });
    new CfnOutput(this, "CognitoClientId", {
      value: this.client.userPoolClientId,
    });
    new CfnOutput(this, "CognitoDomain", { value: this.loginUrl });
  }
}
