import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";

function PanelLoading() {
  return (
    <div>
      <Skeleton className="mb-6 h-10 w-64" />
      <TableSkeleton />
    </div>
  );
}

export default PanelLoading;
