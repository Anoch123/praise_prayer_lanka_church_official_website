import type { Metadata } from "next";

import GiveForm from "@/components/forms/GiveForm";
import { COMMON_TEXTS } from "@/lib/constants/helper_data";

export const metadata: Metadata = {
  title: `Give | ${COMMON_TEXTS.App_name}`,
  description: `Give to ${COMMON_TEXTS.App_name} or bless our pastor.`,
};

export default function GivePage() {
  return (
    <main className="min-h-screen bg-stone-50">
      <header className="bg-[#1c1411] px-5 py-20 text-center text-white sm:py-28">
        <h1 className="text-6xl font-black tracking-tight sm:text-8xl">
          Give<span className="text-red-600">.</span>
        </h1>

        <blockquote className="mx-auto mt-6 max-w-2xl">
          <p className="text-lg leading-relaxed text-stone-300 sm:text-xl">
            “Every man according as he purposeth in his heart, so let him give;
            not grudgingly, or of necessity: for God loveth a cheerful giver.”
          </p>
          <footer className="mt-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-stone-500">
            2 Corinthians 9:7 (KJV)
          </footer>
        </blockquote>
      </header>

      <GiveForm />
    </main>
  );
}