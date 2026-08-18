import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { verifyInitData } from './telegram.js';

const BOT_TOKEN = '123456:TEST-TOKEN-FOR-UNIT-TESTS';

/** Build an initData string exactly the way Telegram does, so the test signs real data. */
function signInitData(fields: Record<string, string>, token = BOT_TOKEN): string {
  const pairs = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .sort();
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  const params = new URLSearchParams(fields);
  params.set('hash', hash);
  return params.toString();
}

function freshFields(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'AAEtest',
    user: JSON.stringify({ id: 777, first_name: 'Ada', username: 'ada', language_code: 'en' }),
    ...overrides,
  };
}

describe('initData verification', () => {
  it('accepts data genuinely signed with the bot token', () => {
    const result = verifyInitData(signInitData(freshFields()), BOT_TOKEN, 86_400);
    assert.equal(result.ok, true);
    assert.equal(result.user?.id, '777');
    assert.equal(result.user?.username, 'ada');
    assert.equal(result.user?.firstName, 'Ada');
  });

  it('rejects data signed with a different token', () => {
    const result = verifyInitData(signInitData(freshFields(), 'other-token'), BOT_TOKEN, 86_400);
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'signature does not match');
  });

  it('rejects tampered fields even when the hash is copied across', () => {
    const original = signInitData(freshFields());
    const params = new URLSearchParams(original);
    params.set('user', JSON.stringify({ id: 999, first_name: 'Mallory' }));
    const result = verifyInitData(params.toString(), BOT_TOKEN, 86_400);
    assert.equal(result.ok, false);
  });

  it('rejects an expired payload', () => {
    const old = String(Math.floor(Date.now() / 1000) - 90_000);
    const result = verifyInitData(signInitData(freshFields({ auth_date: old })), BOT_TOKEN, 86_400);
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'initData has expired');
  });

  it('accepts an old payload when expiry is switched off', () => {
    const old = String(Math.floor(Date.now() / 1000) - 90_000);
    assert.equal(verifyInitData(signInitData(freshFields({ auth_date: old })), BOT_TOKEN, 0).ok, true);
  });

  it('refuses to verify anything when the server has no token', () => {
    const result = verifyInitData(signInitData(freshFields()), '', 86_400);
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'server has no bot token configured');
  });

  it('rejects empty, malformed and unsigned payloads', () => {
    assert.equal(verifyInitData('', BOT_TOKEN, 86_400).ok, false);
    assert.equal(verifyInitData('user=x', BOT_TOKEN, 86_400).reason, 'initData has no hash');
    assert.equal(verifyInitData('user=x&hash=zz', BOT_TOKEN, 86_400).ok, false);
  });

  it('requires a user object with a numeric id', () => {
    const noUser = verifyInitData(
      signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'AAE' }),
      BOT_TOKEN,
      86_400,
    );
    assert.equal(noUser.reason, 'initData has no user');

    const badUser = verifyInitData(
      signInitData(freshFields({ user: JSON.stringify({ first_name: 'No id' }) })),
      BOT_TOKEN,
      86_400,
    );
    assert.equal(badUser.reason, 'user has no id');
  });

  it('ignores the optional signature field when building the check string', () => {
    // Telegram adds `signature` for third party validation; it is excluded from the HMAC.
    const fields = freshFields();
    const initData = signInitData(fields);
    const params = new URLSearchParams(initData);
    params.set('signature', 'some-ed25519-signature');
    assert.equal(verifyInitData(params.toString(), BOT_TOKEN, 86_400).ok, true);
  });
});
