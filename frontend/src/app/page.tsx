import { Cta } from "@/components/landing/Cta";
import { Features } from "@/components/landing/Features";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Proof } from "@/components/landing/Proof";
import { Roles } from "@/components/landing/Roles";

export default function Home() {
  return (
    <div className="mesh-light flex min-h-full flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <Roles />
        <Features />
        <HowItWorks />
        <Proof />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}
