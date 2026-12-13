import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPreview, isBlockedIp } from '../src/preview.ts';

test('private and tunnelled addresses are blocked, public ones are not', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.0.1', '169.254.169.254', '100.100.1.1', '0.0.0.0',
    '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', 'fd00::1', 'fe80::1', 'not-an-ip']) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '104.20.23.154', '172.66.147.243', '2606:4700::1']) assert.equal(isBlockedIp(ip), false, ip);
});

test('preview refuses local, odd-port and non-web links before any request', async () => {
  for (const u of ['http://127.0.0.1/', 'http://[::ffff:7f00:1]/', 'http://localhost/', 'http://printer.local/', 'file:///etc/passwd',
    'http://user:pw@example.com/', 'http://example.com:22/']) {
    await assert.rejects(fetchPreview(u), u);
  }
});
