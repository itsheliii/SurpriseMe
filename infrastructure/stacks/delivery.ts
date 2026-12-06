import { resolve } from "node:path";
import { Stack } from "aws-cdk-lib";
import type { Table } from "aws-cdk-lib/aws-dynamodb";
import { PolicyStatement, Role, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { FilterCriteria, FilterRule, Runtime, StartingPosition } from "aws-cdk-lib/aws-lambda";
import { DynamoEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { CfnScheduleGroup } from "aws-cdk-lib/aws-scheduler";
import { Construct } from "constructs";

const repo = resolve(__dirname, "../..");

export class Delivery extends Construct {
  constructor(scope: Construct, id: string, table: Table, siteUrl: string, senderEmail: string) {
    super(scope, id);

    const group = new CfnScheduleGroup(this, "Schedules");
    const stack = Stack.of(this);
    const schedulerRole = new Role(this, "SchedulerRole", {
      assumedBy: new ServicePrincipal("scheduler.amazonaws.com", {
        conditions: { StringEquals: {
          "aws:SourceAccount": stack.account,
          "aws:SourceArn": group.attrArn,
        } },
      }),
    });
    const bundling = { bundleAwsSDK: true };
    const depsLockFilePath = resolve(repo, "package-lock.json");
    const sendEmail = new NodejsFunction(this, "SendEmail", {
      entry: resolve(repo, "backend/src/functions/delivery/send-surprise-email.ts"),
      depsLockFilePath,
      runtime: Runtime.NODEJS_24_X,
      bundling,
      environment: {
        TABLE_NAME: table.tableName,
        DELIVERY_FROM_EMAIL: senderEmail,
        SITE_URL: siteUrl,
      },
    });
    table.grantReadWriteData(sendEmail);
    sendEmail.addToRolePolicy(new PolicyStatement({
      actions: ["dynamodb:ConditionCheckItem"],
      resources: [table.tableArn],
    }));
    sendEmail.addToRolePolicy(new PolicyStatement({
      actions: ["ses:SendEmail"],
      resources: [stack.formatArn({ service: "ses", resource: "identity", resourceName: senderEmail })],
    }));
    sendEmail.grantInvoke(schedulerRole);

    const scheduleEmail = new NodejsFunction(this, "ScheduleEmail", {
      entry: resolve(repo, "backend/src/functions/delivery/schedule-surprise-email.ts"),
      depsLockFilePath,
      runtime: Runtime.NODEJS_24_X,
      bundling,
      environment: {
        DELIVERY_GROUP_NAME: group.ref,
        DELIVERY_LAMBDA_ARN: sendEmail.functionArn,
        DELIVERY_ROLE_ARN: schedulerRole.roleArn,
      },
    });
    scheduleEmail.addToRolePolicy(new PolicyStatement({
      actions: ["scheduler:CreateSchedule", "scheduler:UpdateSchedule", "scheduler:DeleteSchedule"],
      resources: [stack.formatArn({
        service: "scheduler", resource: "schedule", resourceName: `${group.ref}/surprise-*`,
      })],
    }));
    scheduleEmail.addToRolePolicy(new PolicyStatement({
      actions: ["iam:PassRole"],
      resources: [schedulerRole.roleArn],
      conditions: { StringEquals: { "iam:PassedToService": "scheduler.amazonaws.com" } },
    }));
    scheduleEmail.addEventSource(new DynamoEventSource(table, {
      batchSize: 1,
      startingPosition: StartingPosition.LATEST,
      filters: [FilterCriteria.filter({ dynamodb: { Keys: { SK: { S: FilterRule.isEqual("META") } } } })],
    }));
  }
}
