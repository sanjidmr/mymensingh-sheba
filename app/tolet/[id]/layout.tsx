import { getPublicToletStaticParams } from '@/lib/static-route-params';

export const dynamicParams = true;
export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicToletStaticParams();
}

export default function DynamicRouteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
