import { CfnOutput, RemovalPolicy, NestedStack } from "aws-cdk-lib";
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
  HttpMethods,
} from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";

export class StorageStack extends NestedStack {
  readonly photoBucket: Bucket;

  constructor(scope: Construct, id: string, siteOrigin: string) {
    super(scope, id);

    this.photoBucket = new Bucket(this, "SurprisePhotos", {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      cors: [{
        allowedOrigins: [...new Set([siteOrigin, "http://localhost:5173"])],
        allowedMethods: [HttpMethods.PUT],
        allowedHeaders: ["Content-Type", "If-None-Match"],
      }],
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    new CfnOutput(this, "PhotoBucketName", {
      value: this.photoBucket.bucketName,
    });
  }
}