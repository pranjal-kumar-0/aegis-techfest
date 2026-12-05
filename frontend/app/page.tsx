import { DemoView } from "@/components/demo/DemoView";
import { Hero } from "@/components/demo/Hero";

export default function Home() {
  return (
    <div className="container">
      <Hero />
      <DemoView />
    </div>
  );
}
