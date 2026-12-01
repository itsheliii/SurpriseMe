const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const properties = { UserPoolId: 'pool', ClientId: 'client', CSS: '.background-customizable { background-color: #f7f5fb; }', LogoBase64: Buffer.from('image-bytes').toString('base64') };
function load(send) {
  const exports = {};
  runInNewContext(readFileSync(join(__dirname, 'handler.cjs'), 'utf8'), {
    exports, Buffer,
    require: () => ({
      CognitoIdentityProviderClient: class { send = send; },
      SetUICustomizationCommand: class { constructor(input) { this.input = input; } },
    }),
  });
  return exports.handler;
}

test('create and update send logo bytes and CSS to the intended app client', async () => {
  for (const RequestType of ['Create', 'Update']) {
    let sent;
    const handler = load(async command => { sent = command.input; });
    const result = await handler({ RequestType, ResourceProperties: properties, PhysicalResourceId: RequestType === 'Update' ? 'existing' : undefined });
    assert.equal(sent.UserPoolId, 'pool');
    assert.equal(sent.ClientId, 'client');
    assert.equal(sent.CSS, properties.CSS);
    assert.equal(sent.ImageFile.toString(), 'image-bytes');
    assert.equal(result.PhysicalResourceId, RequestType === 'Update' ? 'existing' : 'branding-pool-client');
  }
});

test('delete does not call Cognito while the owning pool is being removed', async () => {
  const result = await load(() => assert.fail('unexpected SDK call'))({ RequestType: 'Delete', ResourceProperties: properties, PhysicalResourceId: 'existing' });
  assert.equal(result.PhysicalResourceId, 'existing');
});

test('API failures reject so CloudFormation reports a failed deployment', async () => {
  const handler = load(async () => { throw new Error('Cognito rejected branding'); });
  await assert.rejects(handler({ RequestType: 'Create', ResourceProperties: properties }), /Cognito rejected/);
});

test('branding assets fit Cognito upload limits', () => {
  const logo = readFileSync(join(__dirname, 'logo.png'));
  assert.ok(logo.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
  assert.ok(logo.length < 100 * 1024);
  assert.ok(readFileSync(join(__dirname, 'login.css')).length < 3 * 1024);
});
