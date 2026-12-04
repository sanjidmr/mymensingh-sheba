export function isAnalyticsEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_ANALYTICS_ENABLED;
  return process.env.NODE_ENV === 'production' && flag !== 'false';
}
