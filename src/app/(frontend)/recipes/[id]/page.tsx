import { RecipeDetailApp } from "@/components/recipe-detail-app";

export default async function RecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <RecipeDetailApp recipeId={Number(id)} />;
}
