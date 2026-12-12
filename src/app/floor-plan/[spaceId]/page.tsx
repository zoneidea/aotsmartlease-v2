import FullSpaceDetail from "@/features/floor-plan/FullSpaceDetail";
import { readPlanLocation } from "@/lib/floorPlanApi";

export default async function Page({ params, searchParams }: {
  params: Promise<{ spaceId: string }>;
  searchParams: Promise<{ building?: string | string[]; floor?: string | string[] }>;
}) {
  const { spaceId } = await params;
  const { building, floor } = await searchParams;
  const location = readPlanLocation(typeof building === "string" ? building : null, typeof floor === "string" ? floor : null);
  return <FullSpaceDetail spaceId={spaceId} planLocation={location}/>;
}
