import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyAnalyticsTraffic, isKnownAutomationUserAgent } from './traffic-classification.ts';
import { isAnalyticsEnabled } from './enabled.ts';

test('excludes admin, editor, and other non-customer roles from customer traffic', () => {
  for (const role of ['admin', 'news_editor', 'staff']) {
    assert.equal(
      classifyAnalyticsTraffic({
        role,
        userId: 'verified-user',
        userAgent: 'Mozilla/5.0',
        stableVisitorId: true,
      }),
      'internal'
    );
  }
});

test('filters common crawlers and automated browser agents', () => {
  for (const userAgent of [
    'Googlebot/2.1',
    'Mozilla/5.0 (compatible; Bingbot/2.0)',
    'HeadlessChrome/131.0',
    'Playwright',
  ]) {
    assert.equal(isKnownAutomationUserAgent(userAgent), true);
    assert.equal(
      classifyAnalyticsTraffic({
        role: null,
        userId: null,
        userAgent,
        stableVisitorId: true,
      }),
      'bot'
    );
  }
});

test('distinguishes identified customer accounts from anonymous browser visitors', () => {
  assert.equal(
    classifyAnalyticsTraffic({
      role: 'customer',
      userId: 'verified-user',
      userAgent: 'Mozilla/5.0',
      stableVisitorId: true,
    }),
    'authenticated'
  );
  assert.equal(
    classifyAnalyticsTraffic({
      role: null,
      userId: null,
      userAgent: 'Mozilla/5.0',
      stableVisitorId: true,
    }),
    'guest'
  );
  assert.equal(
    classifyAnalyticsTraffic({
      role: null,
      userId: null,
      userAgent: 'Mozilla/5.0',
      stableVisitorId: false,
    }),
    'unidentified'
  );
});

test('never writes development or test analytics, even when explicitly enabled', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFlag = process.env.NEXT_PUBLIC_ANALYTICS_ENABLED;
  try {
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = 'true';
    process.env.NODE_ENV = 'development';
    assert.equal(isAnalyticsEnabled(), false);
    process.env.NODE_ENV = 'test';
    assert.equal(isAnalyticsEnabled(), false);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_ANALYTICS_ENABLED;
    else process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = originalFlag;
  }
});
