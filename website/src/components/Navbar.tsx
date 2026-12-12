import { useContext } from "react";
import { Globe, Github, Star } from "lucide-react";
import mark from "../../../assets/readme/openmotion-mark.svg";
import { Locale, languages, type Language, repository, useCopy } from "@/lib/studio";

export function Navbar({ change }: { change: (lang: Language) => void }) {
  const text = useCopy();
  return <header className="sticky top-0 z-50 bg-ink/90 backdrop-blur-xl">
    <nav className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-2 sm:gap-4">
      <a href="#top" className="flex gap-2 items-center font-display font-semibold mr-auto">
        <img src={mark} width="36" height="36" alt=""/><span className="hidden min-[425px]:inline">OpenMotion</span>
      </a>
      <a className="hidden lg:block text-sm text-paper/75" href="#studio">{text.studio}</a>
      <a className="hidden lg:block text-sm text-paper/75" href="#lab">{text.lab}</a>
      <label className="flex items-center gap-1 text-sm">
        <Globe size={16}/>
        <select className="bg-ink text-paper cursor-pointer" aria-label={text.language} value={useContext(Locale)}
          onChange={event => change(event.target.value as Language)}>
          {Object.entries(languages).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <a href={repository} target="_blank" rel="noopener noreferrer" aria-label={text.star}
        className="flex items-center gap-2 rounded-full border border-white/20 bg-white/[.06] hover:bg-white/10 px-3 sm:px-4 py-2 text-sm">
        <Github size={16}/><span className="hidden sm:inline">{text.star}</span>
        <span className="sm:hidden">Star</span><Star size={14} fill="currentColor" className="text-[#ffbe75]"/>
      </a>
    </nav>
  </header>;
}
