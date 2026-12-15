import type { Metadata } from "next";
import Hero from "../components/home/Hero";
import InstallScene from "../components/home/InstallScene";
import LightsOn from "../components/home/LightsOn";
import Services from "../components/home/Services";
import Businesses from "../components/home/Businesses";
import CameraPlanner from "../components/home/CameraPlanner";
import Proof from "../components/home/Proof";
import About from "../components/home/About";
import Faq from "../components/home/Faq";
import Quote from "../components/home/Quote";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: "Low Voltage Installation in North Jersey | Hudson Smart Installs",
  description:
    "Low-voltage installation and maintenance for homes and small businesses in North Jersey. Security cameras, structured cabling, smart home devices, access control, TV mounting, and more.",
};

/** Homepage, built from design/prototype.html. Each section is a server component. */
export default function Home() {
  return (
    <div className="bg-night-ink text-night-text">
      <Hero />
      <LightsOn />
      <InstallScene />
      <Services />
      <Businesses />
      <CameraPlanner />
      <Proof />
      <About />
      <Faq />
      <Quote />
    </div>
  );
}
