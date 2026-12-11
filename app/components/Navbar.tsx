"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SHOW_GOOGLE_REVIEWS } from "../lib/site-config";

type NavItem = { href: string; label: string };

/** Homepage sections (prototype nav). Rendered as "#id" on the homepage, "/#id" elsewhere. */
const SECTIONS: NavItem[] = [
  { href: "#services", label: "Services" },
  { href: "#business", label: "Businesses" },
  { href: "#planner", label: "Camera planner" },
  { href: "#about", label: "About" },
  { href: "#faq", label: "FAQ" },
];

/** Real pages, kept in the drawer and the footer for crawlers and visitors. */
const PAGES: NavItem[] = [
  { href: "/services", label: "Services" },
  { href: "/about", label: "About us" },
  { href: "/service-areas", label: "Service areas" },
  // /testimonials is live Google reviews: listed only while SHOW_GOOGLE_REVIEWS is on.
  ...(SHOW_GOOGLE_REVIEWS ? [{ href: "/testimonials", label: "Testimonials" }] : []),
  { href: "/contact", label: "Contact" },
];

/**
 * In-page anchors stay plain <a> so SmoothScroll (and the browser) handle them; next/link would
 * call preventDefault on a hash link. Links to another page use next/link.
 */
function NavLink({ href, ...rest }: React.ComponentProps<"a"> & { href: string }) {
  return href.startsWith("#") ? <a href={href} {...rest} /> : <Link href={href} {...rest} />;
}

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // The drawer becomes inert when closed, which drops any focus inside it,
  // so dismissing it (Escape, close button, backdrop) returns focus to the menu button.
  const closeMenu = () => {
    setOpen(false);
    menuButtonRef.current?.focus();
  };

  // On the homepage section links are plain "#id" anchors (smooth-scrolled by SmoothScroll on
  // desktop); on other pages they point back to "/#id".
  const onHome = pathname === "/";
  const sectionHref = (href: string) => (onHome ? href : `/${href}`);

  // Closing the drawer makes it inert, which drops focus. Move focus where the link went:
  // the section for in-page anchors, the menu button for a link to the current page.
  // Real navigations keep Next.js's own focus handling.
  const onDrawerLinkClick = (href: string) => () => {
    setOpen(false);
    if (href.startsWith("#")) {
      requestAnimationFrame(() => {
        const target = document.getElementById(href.slice(1));
        if (!target) return;
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      });
    } else if (href === pathname) {
      menuButtonRef.current?.focus();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) closeMenu();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (open && panelRef.current) panelRef.current.focus();
  }, [open]);

  const quoteHref = sectionHref("#quote");

  // backdrop-blur makes the header the containing block of the fixed drawer, so the closed
  // drawer sits off-canvas inside it. overflow-x-clip hides it without making the header a
  // scroll container (sticky keeps working) and leaves the open drawer's full height visible.
  return (
    <header className="sticky top-0 z-[1100] overflow-x-clip border-b border-white/10 bg-night-ink/85 text-night-text backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] items-center gap-5 px-4 py-3 md:px-[5vw]">
        {/* data-nav-logo*: on the homepage, OwlFlight (home/OwlFlight.tsx) lands the flying owl here.
            The Image is the logo at rest; during the flight OwlFlight lays exact crops of it on top. */}
        <NavLink
          href={onHome ? "#top" : "/"}
          className="relative flex shrink-0 items-center rounded-xl px-1.5 py-1"
          aria-label="Hudson Smart Installs home"
          data-nav-logo=""
        >
          <span aria-hidden="true" data-logo-plate="" className="absolute inset-0 rounded-xl bg-brand-cream" />
          <span data-logo-slot="" className="relative block h-12 w-[94px]">
            <Image
              src="/logohsi.png"
              alt="Hudson Smart Installs"
              // logohsi.png has navy lettering, so on the night header it sits on a light plate
              // (design/PLAN.md). The file is a 1024px square whose artwork (870x525) sits in
              // transparent padding: the box shows the artwork 48px tall without touching the file
              // (.logo-crop in globals.css). The fixed box reserves its space, so nothing shifts.
              width={94}
              height={94}
              preload
              className="logo-crop h-12 w-[94px]"
              data-logo-full=""
            />
          </span>
        </NavLink>

        <nav aria-label="Main" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-6 text-[15px]">
            {SECTIONS.map((item) => (
              <li key={item.href}>
                <NavLink href={sectionHref(item.href)} className="text-night-muted transition hover:text-night-text">
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <a href="tel:+15513047001" className="hidden text-[15px] font-semibold text-night-text hover:text-signal xl:inline">
            (551) 304-7001
          </a>
          <NavLink href={quoteHref} className="btn btn-primary min-h-11 px-[18px] text-[15px]">
            Free quote
          </NavLink>
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-drawer"
            className="grid size-11 place-items-center rounded-lg text-night-text hover:bg-white/10 lg:hidden"
            onClick={() => setOpen(true)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {open && <div aria-hidden className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={closeMenu} />}

      <aside
        id="mobile-drawer"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-drawer-title"
        tabIndex={-1}
        inert={!open}
        className={cn(
          "fixed right-0 top-0 z-50 flex h-dvh w-80 max-w-[85vw] flex-col overflow-y-auto border-l border-night-line bg-night-band text-night-text shadow-xl transition-transform duration-200 lg:hidden",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <span id="mobile-drawer-title" className="text-sm font-semibold uppercase tracking-[0.18em]">
            Menu
          </span>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-lg hover:bg-white/10"
            aria-label="Close menu"
            onClick={closeMenu}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6l-12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <nav aria-label="Menu" className="flex flex-col gap-1 p-4 text-[15px]">
          {SECTIONS.map((item) => {
            const href = sectionHref(item.href);
            return (
              <NavLink
                key={item.href}
                href={href}
                onClick={onDrawerLinkClick(href)}
                className="flex min-h-11 items-center rounded-lg px-3 transition-colors hover:bg-white/10"
              >
                {item.label}
              </NavLink>
            );
          })}

          <NavLink
            href={quoteHref}
            onClick={onDrawerLinkClick(quoteHref)}
            className="btn btn-primary mt-3 min-h-12 text-[15px]"
          >
            Get a free quote
          </NavLink>
          <a href="tel:+15513047001" className="btn btn-ghost mt-2 min-h-12 text-[15px]">
            Call (551) 304-7001
          </a>

          <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-night-muted">Pages</p>
          {PAGES.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={onDrawerLinkClick(item.href)}
              aria-current={pathname === item.href ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-3 text-night-muted transition-colors hover:bg-white/10 hover:text-night-text",
                pathname === item.href && "bg-white/10 text-night-text"
              )}
            >
              {item.label}
            </Link>
          ))}

          <div className="mt-4 border-t border-white/10 px-3 pt-3 text-xs text-night-muted">
            <p>Mon-Sat, 8:00 AM - 6:00 PM</p>
            <p>Jersey City and North Jersey</p>
          </div>
        </nav>
      </aside>
    </header>
  );
}
