import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  ResourceNotFoundException,
  SchedulerClient,
  UpdateScheduleCommand,
  type CreateScheduleCommandInput,
} from "@aws-sdk/client-scheduler";
import type { DynamoDBStreamEvent, StreamRecord } from "aws-lambda";

const scheduler = new SchedulerClient({});

function deliveryDetails(image: StreamRecord["NewImage"]) {
  const email = image?.recipientEmail?.S;
  const deliverAt = image?.deliverAt?.S;
  if (!email || !deliverAt || image?.status?.S === "cancelled") return undefined;
  return { email, deliverAt };
}

export async function handler(event: DynamoDBStreamEvent): Promise<void> {
  for (const record of event.Records) {
    const item = record.dynamodb;
    const pk = item?.Keys?.PK?.S;
    if (!pk?.startsWith("SURPRISE#") || item?.Keys?.SK?.S !== "META") continue;

    const before = deliveryDetails(item.OldImage);
    const after = deliveryDetails(item.NewImage);
    if (before?.email === after?.email && before?.deliverAt === after?.deliverAt) continue;

    const surpriseId = pk.slice("SURPRISE#".length);
    const groupName = process.env.DELIVERY_GROUP_NAME;
    const name = `surprise-${surpriseId}`;
    if (!after) {
      try {
        await scheduler.send(new DeleteScheduleCommand({ GroupName: groupName, Name: name }));
      } catch (error) {
        if (!(error instanceof ResourceNotFoundException)) throw error;
      }
      continue;
    }

    // A near-term reveal may pass before the stream record is processed.
    const revealTime = Date.parse(after.deliverAt);
    const now = Date.now();
    const invokeAt = new Date(revealTime > now ? revealTime : now + 60_000);
    const schedule: CreateScheduleCommandInput = {
      Name: name,
      GroupName: groupName,
      ScheduleExpression: `at(${invokeAt.toISOString().slice(0, 19)})`,
      ScheduleExpressionTimezone: "UTC",
      FlexibleTimeWindow: { Mode: "OFF" },
      ActionAfterCompletion: "DELETE",
      Target: {
        Arn: process.env.DELIVERY_LAMBDA_ARN,
        RoleArn: process.env.DELIVERY_ROLE_ARN,
        Input: JSON.stringify({ surpriseId, deliverAt: after.deliverAt }),
        RetryPolicy: { MaximumEventAgeInSeconds: 600, MaximumRetryAttempts: 3 },
      },
    };
    try {
      await scheduler.send(new UpdateScheduleCommand(schedule));
    } catch (error) {
      if (!(error instanceof ResourceNotFoundException)) throw error;
      await scheduler.send(new CreateScheduleCommand(schedule));
    }
  }
}
