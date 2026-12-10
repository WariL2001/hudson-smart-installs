import Link from "next/link";
import Image from "next/image";
import { GOOGLE_REVIEW_URL, SHOW_GOOGLE_REVIEWS } from "../lib/site-config";

const PAGES = [
  { href: "/services", label: "Services" },
  { href: "/about", label: "About us" },
  { href: "/service-areas", label: "Service areas" },
  // /testimonials is live Google reviews: listed only while SHOW_GOOGLE_REVIEWS is on.
  ...(SHOW_GOOGLE_REVIEWS ? [{ href: "/testimonials", label: "Testimonials" }] : []),
  { href: "/contact", label: "Contact" },
];

export default function Footer() {
  return (
    <footer className="border-t border-night-line bg-night-ink text-night-muted">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 md:grid-cols-[1.3fr_0.8fr_1fr] md:px-[5vw]">
        <div>
          <Link
            href="/"
            className="inline-flex rounded-xl bg-brand-cream px-1.5 py-1"
            aria-label="Hudson Smart Installs home"
          >
            {/* Same file and crop as the navbar: navy lettering on a light plate. */}
            <Image src="/logohsi.png" alt="Hudson Smart Installs" width={94} height={94} className="logo-crop h-12 w-[94px]" />
          </Link>
          <p className="mt-4 max-w-sm text-[15px]">
            Low-voltage installs for homes and small businesses in Hudson County and North Jersey. Neat,
            labeled work and a clear walkthrough at the end.
          </p>
          <p className="mt-3 text-sm">Based in Jersey City. Serving Hudson, Essex and Bergen counties.</p>
        </div>

        <nav aria-label="Pages">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-night-text">Pages</p>
          <ul className="mt-4 grid gap-2 text-[15px]">
            {PAGES.map((page) => (
              <li key={page.href}>
                <Link href={page.href} className="hover:text-night-text">
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-night-text">Contact</p>
          <ul className="mt-4 grid gap-2 text-[15px]">
            <li><a href="tel:+15513047001" className="hover:text-night-text">Call (551) 304-7001</a></li>
            <li><a href="sms:+12012757451" className="hover:text-night-text">Send a text message</a></li>
            <li>
              <a href="mailto:info@hudsonsmartinstalls.com" className="hover:text-night-text">
                info@hudsonsmartinstalls.com
              </a>
            </li>
            <li>
              <a href="https://wa.me/12012757451" target="_blank" rel="noopener noreferrer" className="hover:text-night-text">
                Message on WhatsApp
              </a>
            </li>
            <li className="text-sm">Mon-Sat, 8:00 AM - 6:00 PM</li>
          </ul>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1240px] flex-col gap-3 border-t border-night-line px-4 py-6 text-sm md:flex-row md:items-center md:justify-between md:px-[5vw]">
        <p>
          © {new Date().getFullYear()} Hudson Smart Installs LLC · Low-voltage installs in Hudson County &amp; North
          Jersey
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/privacy" className="hover:text-night-text">Privacy</Link>
          <Link href="/terms" className="hover:text-night-text">Terms</Link>
          {SHOW_GOOGLE_REVIEWS && (
            <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" className="hover:text-night-text">
              Leave a Google review
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
