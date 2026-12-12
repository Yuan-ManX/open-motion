import { useState } from "react";
import { Copy } from "lucide-react";

const setup = `git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm install
npm run dev`;

export function QuickStart() {
  const [status, setStatus] = useState("Copy commands");
  async function copy() {
    try {
      await navigator.clipboard.writeText(setup);
      setStatus("Copied");
    } catch {
      setStatus("Select the commands below to copy");
    }
  }
  return (
    <section id="start" className="max-w-4xl px-6 mx-auto py-24 scroll-mt-16">
      <h2 className="font-display text-4xl font-semibold tracking-tight">Run OpenMotion locally</h2>
      <p className="text-mist mt-4">Install Node.js 22.12 or later and Git. The built-in mock provider works without an API key.</p>
      <div className="mt-7 rounded-xl border border-edge2 bg-ink2">
        <div className="flex justify-between items-center px-5 py-3 border-b border-edge text-sm">
          Terminal
          <button onClick={copy} className="flex gap-2 items-center text-[#ff956c]" aria-live="polite"><Copy size={15}/>{status}</button>
        </div>
        <pre className="overflow-auto p-5 text-sm leading-7"><code>{setup}</code></pre>
      </div>
      <p className="mt-5 text-mist">Open <a href="http://localhost:4000/" className="text-paper underline">localhost:4000</a> and choose a provider in API Settings to connect your model.</p>
    </section>
  );
}
