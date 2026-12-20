import type { Metadata } from "next";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Features from "./components/Features";
import Sidebar from "./components/Sidebar";
import HowItWorks from "./components/HowItWorks";
import Pricing from "./components/Pricing";
import Faq from "./components/Faq";
import Footer from "./components/Footer";
import styles from "./home.module.css";

const title = "StemHub — Gestion de versions pour producteurs";
const description =
  "Sauvegardez chaque version de vos projets FL Studio, comparez vos mixages et collaborez sans écraser l’original.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "fr_FR", siteName: "StemHub", url: "/", title, description },
  twitter: { card: "summary_large_image" },
};

export default function Home() {
  return (
    <div lang="fr" className={styles.home} id="top">
      <div className={styles.site}>
        <Navbar />
        <main>
          <Hero />
          <div className={styles.columns}>
            <Features />
            <Sidebar />
          </div>
          <HowItWorks />
          <Pricing />
          <Faq />
        </main>
        <Footer />
      </div>
    </div>
  );
}
