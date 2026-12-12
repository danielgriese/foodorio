import { CaptureReviewApp } from "@/components/capture-review-app";

export default async function CaptureReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <CaptureReviewApp draftId={Number(id)} />;
}
