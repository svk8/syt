import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPrivateOrLoopbackHost,
  validateCalendarProxyUrl,
  validateGoogleCalendarPath,
  validateYouGileProxyPath,
} from './proxyRules';

test('validateCalendarProxyUrl accepts Google Calendar webcal and https URLs', () => {
  const res1 = validateCalendarProxyUrl(
    'https://calendar.google.com/calendar/ical/user%40gmail.com/private-abc123/basic.ics'
  );
  assert.equal(res1.ok, true);

  const res2 = validateCalendarProxyUrl(
    'webcal://calendar.yandex.ru/export/ics.xml?private_token=xyz'
  );
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.equal(res2.url.protocol, 'https:');
  }
});

test('validateCalendarProxyUrl blocks SSRF private, loopback, metadata, and non-allowlisted hosts', () => {
  const badUrls = [
    'http://127.0.0.1:8080/secret',
    'http://localhost/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal.ics',
    'http://192.168.1.10/cal.ics',
    'http://172.16.0.5/cal.ics',
    'https://[::1]/cal.ics',
    'https://2130706433/cal.ics',
    'https://user:pass@calendar.google.com/calendar/ical/a/basic.ics',
    'https://calendar.google.com:8443/calendar/ical/a/basic.ics',
    'https://evil.example.com/feed.ics',
    'file:///etc/passwd',
  ];

  for (const url of badUrls) {
    const res = validateCalendarProxyUrl(url);
    assert.equal(res.ok, false, `Expected rejection for ${url}`);
  }
});

test('isPrivateOrLoopbackHost detects numeric/hex/ipv6 private hosts', () => {
  assert.equal(isPrivateOrLoopbackHost('169.254.169.254'), true);
  assert.equal(isPrivateOrLoopbackHost('0x7f000001'), true);
  assert.equal(isPrivateOrLoopbackHost('metadata.google.internal'), true);
  assert.equal(isPrivateOrLoopbackHost('calendar.google.com'), false);
});

test('validateYouGileProxyPath allows valid YouGile v2 routes and rejects traversal', () => {
  assert.deepEqual(validateYouGileProxyPath('boards'), { ok: true, path: 'boards' });
  assert.deepEqual(validateYouGileProxyPath('/tasks/7f9c00c9-5aaa-457f-959b-be09bd39036b'), {
    ok: true,
    path: 'tasks/7f9c00c9-5aaa-457f-959b-be09bd39036b',
  });
  assert.equal(validateYouGileProxyPath('../users').ok, false);
  assert.equal(validateYouGileProxyPath('tasks/../../admin').ok, false);
  assert.equal(validateYouGileProxyPath('auth/keys').ok, false);
});

test('validateGoogleCalendarPath allows only /calendar/* paths including @ group IDs', () => {
  assert.equal(
    validateGoogleCalendarPath('calendar/ical/test/private-123/basic.ics').ok,
    true
  );
  assert.equal(
    validateGoogleCalendarPath(
      'calendar/ical/vgei6t32sems8mpf2vja9ncvfo@group.calendar.google.com/private-abc/basic.ics'
    ).ok,
    true
  );
  assert.equal(validateGoogleCalendarPath('o/oauth2/token').ok, false);
  assert.equal(validateGoogleCalendarPath('calendar/../etc/passwd').ok, false);
});
