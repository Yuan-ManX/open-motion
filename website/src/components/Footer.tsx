import { ArrowUp, Github } from "lucide-react";
import { repository, useCopy } from "@/lib/studio";

export function Footer() {
  const text = useCopy();
  return <footer className="text-center py-24 px-5 border-t border-edge bg-[radial-gradient(ellipse_at_bottom,#582016,transparent_70%)]">
    <h2 className="text-4xl md:text-6xl tracking-tight font-display">{text.end}</h2>
    <p className="mx-auto max-w-xl mt-6 text-base leading-7 text-paper/70">{text.outro}</p>
    <a href={repository} className="my-9 inline-flex items-center gap-3 rounded-full px-6 py-4 bg-paper text-ink hover:bg-[#ffab87]">
      <Github size={20}/>{text.github}
    </a>
    <div><a href="#top" className="inline-flex items-center gap-2 text-sm text-paper/70">{text.top}<ArrowUp size={15}/></a></div>
  </footer>;
}
