import { resolve } from "node:path";
import { CfnOutput } from "aws-cdk-lib";
import { CfnStage, CorsHttpMethod, HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type { ITable } from "aws-cdk-lib/aws-dynamodb";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { Construct } from "constructs";
import type { AuthStack } from "./auth";

const repo = resolve(__dirname, "../..");

const routes = [
  {
    id: "CreateSurprise",
    file: "surprises/create-surprise",
    method: HttpMethod.POST,
    path: "/surprises",
    writes: true,
  },
  {
    id: "ListSurprises",
    file: "surprises/list-my-surprises",
    method: HttpMethod.GET,
    path: "/surprises",
  },
  {
    id: "GetSurprise",
    file: "surprises/get-surprise",
    method: HttpMethod.GET,
    path: "/surprises/{id}",
  },
  {
    id: "UpdateSurprise",
    file: "surprises/update-surprise",
    method: HttpMethod.PATCH,
    path: "/surprises/{id}",
    writes: true,
  },
  {
    id: "DeleteSurprise",
    file: "surprises/delete-surprise",
    method: HttpMethod.DELETE,
    path: "/surprises/{id}",
    writes: true,
  },
  {
    id: "CreateShareLink",
    file: "surprises/create-share-link",
    method: HttpMethod.POST,
    path: "/surprises/{id}/share-link",
    writes: true,
  },
  {
    id: "RequestPhotoUpload",
    file: "media/upload-photo",
    method: HttpMethod.POST,
    path: "/surprises/{id}/photos/upload-url",
    photoAccess: "upload",
  },
  {
    id: "ConfirmPhotoUpload",
    file: "media/upload-photo",
    method: HttpMethod.POST,
    path: "/surprises/{id}/photos/confirm",
    photoAccess: "confirm",
    writes: true,
  },
  {
    id: "OpenSurprise",
    file: "open/open-surprise",
    method: HttpMethod.GET,
    path: "/open/{token}",
    public: true,
    photoAccess: "read",
  },

  {
    id: "AddMessage",
    file: "messages/add-message",
    method: HttpMethod.POST,
    path: "/surprises/{id}/messages",
    writes: true,
  },
  {
    id: "CreateInvite",
    file: "invites/create-invite",
    method: HttpMethod.POST,
    path: "/surprises/{id}/invites",
    writes: true,
  },
  {
    id: "ContributeMessage",
    file: "messages/contribute-message",
    method: HttpMethod.POST,
    path: "/contribute/{token}/messages",
    writes: true,
    public: true,
  },
];

export class ApiStack extends Construct {
  readonly apiUrl: string;
  constructor(
    scope: Construct,
    id: string,
    auth: AuthStack,
    table: ITable,
    siteOrigin: string,
    photoBucket: IBucket,
  ) {
    super(scope, id);

    const authorizer = new HttpUserPoolAuthorizer("Cognito", auth.userPool, {
      userPoolClients: [auth.client],
    });
    const api = new HttpApi(this, "Api", {
      corsPreflight: {
        allowOrigins: [...new Set([siteOrigin, "http://localhost:5173"])],
        allowHeaders: ["Authorization", "Content-Type"],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.PATCH,
          CorsHttpMethod.DELETE,
        ],
      },
    });

    const stage = api.defaultStage!.node.defaultChild as CfnStage;
        stage.defaultRouteSettings = {
        throttlingRateLimit: 15,
        throttlingBurstLimit: 30,
    };

    for (const route of routes) {
      const handler = new NodejsFunction(this, route.id, {
        entry: resolve(repo, `backend/src/functions/${route.file}.ts`),
        depsLockFilePath: resolve(repo, "package-lock.json"),
        handler: "handler",
        runtime: Runtime.NODEJS_24_X,
        bundling: { bundleAwsSDK: true },
        environment: { TABLE_NAME: table.tableName, SITE_URL: siteOrigin },
      });
      table.grantReadData(handler);
      if (route.writes) {
        table.grantWriteData(handler);
      }

      if (route.photoAccess) {
        handler.addEnvironment("PHOTO_BUCKET_NAME", photoBucket.bucketName);
        if (route.photoAccess === "upload") {
          photoBucket.grantPut(handler, "surprises/*");
        } else {
          photoBucket.grantRead(handler, "surprises/*");
        }
      }

      api.addRoutes({
        path: route.path,
        methods: [route.method],
        integration: new HttpLambdaIntegration(`${route.id}Integration`, handler),
        authorizer: route.public ? undefined : authorizer,
      });
    }

    this.apiUrl = api.apiEndpoint;
    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
  }
}
