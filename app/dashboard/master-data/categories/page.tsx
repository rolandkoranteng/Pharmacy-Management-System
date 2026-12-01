"use client";

import { CategoriesView } from "@/components/pharma/categories-view";

export default function MasterCategoriesPage() {
  return (
    <CategoriesView
      title="Medicine Categories"
      description="Maintain standardized therapeutic categories across the pharmacy."
      tabMode="master-data"
    />
  );
}
