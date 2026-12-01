"use client";

import { CategoriesView } from "@/components/pharma/categories-view";

export default function MedicineCategoriesPage() {
  return (
    <CategoriesView
      title="Medicine Categories"
      description="Organize your pharmacy inventory into therapeutic classes."
      tabMode="medicines"
    />
  );
}
