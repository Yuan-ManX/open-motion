import { LightTrail } from "@/components/LightTrail";
import { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { StudioTour } from "@/components/StudioTour";
import { MotionLab } from "@/components/MotionLab";
import { Footer } from "@/components/Footer";
import { languages, Locale, type Language } from "@/lib/studio";

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const preferred = localStorage.getItem("om-language") || "en";
    return Object.keys(languages).includes(preferred) ? preferred as Language : "en";
  });
  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : language;
  }, [language]);
  return <Locale.Provider value={language}>
    <div id="top" className="min-h-screen bg-ink text-paper">
      <Navbar change={value => {
        localStorage.setItem("om-language", value);
        setLanguage(value);
      }}/>
      <LightTrail/>
      <main>
        <Hero />
        <StudioTour />
        <MotionLab />
      </main>
      <Footer />
    </div>
  </Locale.Provider>;
}
