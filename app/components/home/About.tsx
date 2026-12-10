import Link from "next/link";
import MediaSlot from "./MediaSlot";

const FACTS = [
  { title: "Networking first", text: "Cameras and smart devices on a properly set up network" },
  { title: "One person, start to finish", text: "The person who quotes is the person who installs" },
  { title: "Local", text: "Based in Hudson County" },
  { title: "Explained clearly", text: "English and Spanish" },
];

export default function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="bg-night-band px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto grid max-w-[1240px] items-center gap-[clamp(20px,4vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* Slot A1: a REAL photo of the owner on a job (design/MEDIA.md). Never AI. */}
        <div className="aspect-[16/10] overflow-hidden rounded-[20px] md:aspect-[4/5]">
          <MediaSlot slot="A1" label="Owner on a job" source="Real photo" className="h-full" />
        </div>
        <div>
          <h2 id="about-title" className="h2-display">A field tech who also writes code</h2>
          <p className="lede">
            I&apos;m Wari, owner of Hudson Smart Installs. I studied engineering in Ecuador, I&apos;m finishing a Computer
            Science degree, and I&apos;ve spent years pulling cable, installing equipment and configuring networks. That mix
            is why the systems I install are tidy, secure and set up the right way, not just mounted on a wall.
          </p>
          <ul className="mt-6 grid grid-cols-2 gap-3">
            {FACTS.map((fact) => (
              <li key={fact.title} className="rounded-[14px] border border-night-line bg-night-panel px-4 py-3.5">
                <b className="block font-display text-lg">{fact.title}</b>
                <span className="text-sm text-night-muted">{fact.text}</span>
              </li>
            ))}
          </ul>
          <Link href="/about" className="mt-5 inline-block text-[15px] text-signal hover:underline">
            More about how I work
          </Link>
        </div>
      </div>
    </section>
  );
}
