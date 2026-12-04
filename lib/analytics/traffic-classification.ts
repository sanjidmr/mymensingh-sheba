const KNOWN_AUTOMATION_USER_AGENT =
  /bot|crawler|spider|slurp|headlesschrome|lighthouse|playwright|puppeteer|facebookexternalhit|slackbot|preview/i;

export type AnalyticsTrafficClass =
  | 'guest'
  | 'authenticated'
  | 'internal'
  | 'bot'
  | 'unidentified';

export function isKnownAutomationUserAgent(userAgent: string): boolean {
  return KNOWN_AUTOMATION_USER_AGENT.test(userAgent);
}

export function classifyAnalyticsTraffic(input: {
  role: string | null;
  userId: string | null;
  userAgent: string;
  stableVisitorId: boolean;
}): AnalyticsTrafficClass {
  if (input.role && input.role !== 'customer') return 'internal';
  if (isKnownAutomationUserAgent(input.userAgent)) return 'bot';
  if (input.userId && input.role === 'customer') return 'authenticated';
  return input.stableVisitorId ? 'guest' : 'unidentified';
}
