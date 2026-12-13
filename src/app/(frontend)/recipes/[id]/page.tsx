import { RecipeDetailApp } from "@/components/recipe-detail-app";
import { videoDownloaderConfigFromEnv } from "@/media/video-downloader";

export default async function RecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <RecipeDetailApp
      recipeId={Number(id)}
      videoDownloader={Boolean(videoDownloaderConfigFromEnv())}
    />
  );
}
