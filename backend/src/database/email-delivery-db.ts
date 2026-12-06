import { DeleteCommand, GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import type { Surprise } from "@surpriseme/shared";
import { db, getTableName } from "./client";
import { getSurprise } from "./surprises-db";

function claimKey(surpriseId: string, deliverAt: string) {
  return { PK: `SURPRISE#${surpriseId}`, SK: `EMAIL#${deliverAt}` };
}

export async function claimEmailDelivery(
  surprise: Surprise,
  email: string,
  tokenHash: string,
): Promise<boolean> {
  const table = getTableName();
  try {
    await db.send(new TransactWriteCommand({
      TransactItems: [
        { ConditionCheck: {
          TableName: table,
          Key: { PK: `SURPRISE#${surprise.id}`, SK: "META" },
          ConditionExpression: "recipientEmail = :email AND deliverAt = :at AND #status <> :cancelled",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":email": email, ":at": surprise.deliverAt, ":cancelled": "cancelled" },
        } },
        { Put: {
          TableName: table,
          Item: { ...claimKey(surprise.id, surprise.deliverAt), tokenHash },
          ConditionExpression: "attribute_not_exists(PK)",
        } },
        { Put: {
          TableName: table,
          Item: { PK: `EMAIL_LINK#${tokenHash}`, SK: "LINK", surpriseId: surprise.id },
          ConditionExpression: "attribute_not_exists(PK)",
        } },
      ],
    }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === "TransactionCanceledException" &&
        "CancellationReasons" in error && Array.isArray(error.CancellationReasons) &&
        error.CancellationReasons.length === 3 &&
        error.CancellationReasons.every(({ Code }) => Code === "None" || Code === "ConditionalCheckFailed") &&
        error.CancellationReasons.some(({ Code }) => Code === "ConditionalCheckFailed")) {
      return false;
    }
    throw error;
  }
}

export async function releaseEmailDelivery(surprise: Surprise, tokenHash: string): Promise<void> {
  await db.send(new DeleteCommand({
    TableName: getTableName(),
    Key: claimKey(surprise.id, surprise.deliverAt),
    ConditionExpression: "tokenHash = :hash",
    ExpressionAttributeValues: { ":hash": tokenHash },
  }));
}

export async function getSurpriseByEmailTokenHash(tokenHash: string): Promise<Surprise | null> {
  const result = await db.send(new GetCommand({
    TableName: getTableName(),
    Key: { PK: `EMAIL_LINK#${tokenHash}`, SK: "LINK" },
    ConsistentRead: true,
  }));
  const id: unknown = result.Item?.surpriseId;
  return typeof id === "string" ? getSurprise(id, true) : null;
}
