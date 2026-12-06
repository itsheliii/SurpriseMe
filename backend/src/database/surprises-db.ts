// The ONLY place that reads/writes surprise items in DynamoDB.
// Knows nothing about HTTP, emails, or login.
import {GetCommand, PutCommand, QueryCommand, UpdateCommand} from "@aws-sdk/lib-dynamodb";
import type { PhotoAttachment, Surprise, SurpriseStatus, UpdateSurpriseInput} from "@surpriseme/shared";
import { badRequest } from "../utils/errors";
import { db, getTableName } from "./client";


// The table stores extra key fields for lookups, plus the token hash.
// This removes them so the rest of the app only sees a clean Surprise.
// The token hash must NEVER leave the database layer.
function toSurprise(item: Record<string, unknown>): Surprise {
  const { PK, SK , GSI1PK, GSI1SK, GSI2PK, GSI2SK, shareTokenHash, photoKey, ...surprise } = item; 
  return surprise as unknown as Surprise;
}

export async function saveSurprise(surprise: Surprise): Promise<void> {
  await db.send(
    new PutCommand({
      TableName: getTableName(),
      Item: {
        PK: `SURPRISE#${surprise.id}`, // main key: which surprise
        SK: "META",                    // sort key: the main info item
        GSI1PK: `OWNER#${surprise.ownerId}`,   // lets the dashboard list "my surprises"
        GSI1SK: `SURPRISE#${surprise.createdAt}`,
        ...surprise,
      },
      // Safety: never overwrite an existing surprise by accident.
      ConditionExpression: "attribute_not_exists(PK)",
    })
  );
}


// Returns the surprise, or null if it doesn't exist.
export async function getSurprise(id: string, consistentRead?: boolean): Promise<Surprise | null> {
  const result = await db.send(
    new GetCommand({
      TableName: getTableName(),
      Key: { PK: `SURPRISE#${id}`, SK: "META" },
      ...(consistentRead ? { ConsistentRead: true } : {}),
    })
  );
  return result.Item ? toSurprise(result.Item) : null;
}

// All Surprises owned by one user, newest first (uses the GSI1 index).
export async function listSurprisesByOwner(ownerId: string): Promise<Surprise[]> {
  const result = await db.send(
    new QueryCommand({
      TableName: getTableName(),
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :ownerId",
      ExpressionAttributeValues: {
        ":ownerId": `OWNER#${ownerId}`,
      },
      ScanIndexForward: false, // newest first
    })
  );
  return (result.Items?? []).map(toSurprise);
}

// Saves the HASH of the private link token on the surprise
// Replacing it makes an older link stop working.
export async function setShareTokenHash(id: string, tokenHash: string): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: getTableName(),
      Key: { PK: `SURPRISE#${id}`, SK: "META" },
      UpdateExpression: "SET shareTokenHash = :hash, GSI2PK = :gsi2pk, GSI2SK = :gsi2sk, updatedAt = :now",
      ConditionExpression: "attribute_exists(PK)", // must already exist
      ExpressionAttributeValues: {
        ":hash": tokenHash,
        ":gsi2pk": `SHARE#${tokenHash}`, // lets us find the surprsie of a token
        ":gsi2sk": `SURPRISE#${id}`,
        ":now": new Date().toISOString(),
      },
    })
  )
}


// Finds a surprise from a token hash (uses the GSI2 index). Null if no match.
export async function getSurpriseByTokenHash(tokenHash: string): Promise<Surprise | null> {
  const result = await db.send(
    new QueryCommand({
      TableName: getTableName(),
      IndexName: "GSI2",
      KeyConditionExpression: "GSI2PK = :token",
      ExpressionAttributeValues: { ":token": `SHARE#${tokenHash}` },
      Limit: 1,
    })
  );
  const item = result.Items?.[0];
  return item ? toSurprise(item) : null;
}


// Changes only the fields you pass in. REturns the updated surprise
// the firld names comes from a zod-checked object, so nobody can write arbitrary coloums

// Changes only the fields you pass in. Returns the updated surprise.
// The field names come from a zod-checked object, so nobody can write arbitrary columns.
export async function updateSurpriseFields(
  id: string,
  changes: UpdateSurpriseInput
): Promise<Surprise> {
  const names: Record<string, string> = { "#updatedAt": "updatedAt" };
  const values: Record<string, unknown> = { ":now": new Date().toISOString() };
  const sets: string[] = ["#updatedAt = :now"];
  const removes: string[] = [];

  Object.entries(changes).forEach(([field, value], i) => {
    if (value === undefined) return;
    names[`#f${i}`] = field;
    if (field === "recipientEmail" && value === null) {
      removes.push(`#f${i}`);
      return;
    }
    values[`:v${i}`] = value;
    sets.push(`#f${i} = :v${i}`);
  });

  const updateExpression = `SET ${sets.join(", ")}` +
    (removes.length ? ` REMOVE ${removes.join(", ")}` : "");
  const result = await db.send(
    new UpdateCommand({
      TableName: getTableName(),
      Key: { PK: `SURPRISE#${id}`, SK: "META" },
      UpdateExpression: updateExpression,
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    })
  );
  return toSurprise(result.Attributes ?? {});
}

// Changes only the status (draft, scheduled, delivered, cancelled).
export async function setSurpriseStatus(id: string, status: SurpriseStatus): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: getTableName(),
      Key: { PK: `SURPRISE#${id}`, SK: "META" },
      UpdateExpression: "SET #status = :status, updatedAt = :now",
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":status": status, ":now": new Date().toISOString() },
    })
  );
}

export async function saveSurprisePhoto(
  surprise: Surprise,
  photo: PhotoAttachment,
  key: string,
): Promise<void> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: getTableName(),
        Key: { PK: `SURPRISE#${surprise.id}`, SK: "META" },
        UpdateExpression: "SET photo = :photo, photoKey = :key, updatedAt = :now",
        ConditionExpression:
          "ownerId = :owner AND deliverAt = :deliverAt AND #status = :status AND attribute_not_exists(photo)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":owner": surprise.ownerId,
          ":deliverAt": surprise.deliverAt,
          ":status": surprise.status,
          ":photo": photo,
          ":key": key,
          ":now": new Date().toISOString(),
        },
      }),
    );
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "ConditionalCheckFailedException") {
      throw error;
    }

    const latest = await getSurprise(surprise.id);
    if (latest?.ownerId === surprise.ownerId && latest.photo?.id === photo.id) {
      return;
    }

    throw badRequest("The surprise changed before the photo could be saved. Reload and try again.");
  }
}
