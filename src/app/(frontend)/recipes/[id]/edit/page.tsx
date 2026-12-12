import { RecipeEditApp } from "@/components/recipe-edit-app";

export default async function RecipeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <RecipeEditApp recipeId={Number(id)} />;
}
