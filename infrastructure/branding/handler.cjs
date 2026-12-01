// CloudFormation's CSS attachment cannot upload a logo. Apply both together
// through Cognito's SDK, which expects the image as bytes, not base64 text.
exports.handler = async (event) => {
  const physicalId = event.PhysicalResourceId || `branding-${event.ResourceProperties.UserPoolId}-${event.ResourceProperties.ClientId}`;
  // The owning app client/user pool removes its branding during stack teardown.
  if (event.RequestType === "Delete") return { PhysicalResourceId: physicalId };

  const { CognitoIdentityProviderClient, SetUICustomizationCommand } = require("@aws-sdk/client-cognito-identity-provider");
  const client = new CognitoIdentityProviderClient({});
  const { UserPoolId, ClientId, CSS, LogoBase64 } = event.ResourceProperties;
  await client.send(new SetUICustomizationCommand({
    UserPoolId, ClientId, CSS,
    ImageFile: Buffer.from(LogoBase64, "base64"),
  }));
  return { PhysicalResourceId: physicalId };
};
