import { HomeApp } from "@/components/home-app";
import { isModelConfigured } from "@/extraction/models";

export default function Home() {
  return <HomeApp voiceFilter={isModelConfigured()} />;
}
