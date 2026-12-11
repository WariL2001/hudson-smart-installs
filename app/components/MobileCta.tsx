"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function MobileCta() {
  const [show, setShow] = useState(false);
  const quoteHref = usePathname() === "/" ? "#quote" : "/#quote";

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-[1000] flex items-center gap-2 border-t border-night-line bg-night-ink/95 backdrop-blur-md p-3 md:hidden transition-transform duration-300 ${
        show ? "translate-y-0" : "translate-y-full"
      }`}
      // inert, not aria-hidden: hidden links must also leave the tab order.
      inert={!show}
    >
      <a
        href="tel:+15513047001"
        className="btn btn-ghost min-h-11 flex-1 text-sm"
      >
        <svg
          className="mr-1.5 h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.79 19.79 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
        </svg>
        Call now
      </a>
      {/* Plain anchor: next/link would bypass in-page anchor handling. */}
      <a href={quoteHref} className="btn btn-primary min-h-11 flex-1 text-sm">
        Free quote
      </a>
    </div>
  );
}
