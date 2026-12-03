"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PropertyForm from "@/components/PropertyForm";
import { Card, PageHeader, Spinner } from "@/components/ui";
import { BuildingIcon } from "@/components/icons";

function NewPropertyContent() {
  const isPlot = useSearchParams().get("type") === "PLOT";
  return (
    <div className="space-y-4">
      <PageHeader
        icon={BuildingIcon}
        title={isPlot ? "Add Plot" : "Add Property"}
        subtitle="New listing — save first, then add photos, video, and location on the edit page"
      />
      <Card className="p-5">
        <PropertyForm defaultType={isPlot ? "PLOT" : "APARTMENT"} />
      </Card>
    </div>
  );
}

export default function NewPropertyPage() {
  return <Suspense fallback={<Spinner />}><NewPropertyContent /></Suspense>;
}
