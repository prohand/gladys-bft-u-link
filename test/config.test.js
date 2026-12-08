import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('an empty config gets the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.equal(hasCredentials(normalizeConfig()), false);
});

test('the email is trimmed and the interval typed and bounded', () => {
  const config = normalizeConfig({
    email: '  me@example.com ',
    password: 'pw',
    poll_frequency: '120',
  });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.poll_frequency, 120);
  assert.equal(hasCredentials(config), true);
  assert.equal(normalizeConfig({ poll_frequency: 1 }).poll_frequency, 10);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 30);
});
