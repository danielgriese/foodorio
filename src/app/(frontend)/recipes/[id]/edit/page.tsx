import { RecipeEditApp } from "@/components/recipe-edit-app";
import { isModelConfigured } from "@/extraction/models";

export default async function RecipeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <RecipeEditApp recipeId={Number(id)} ingredientSuggestions={isModelConfigured()} />;
}
