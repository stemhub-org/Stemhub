import Link from "next/link";
import { House, KeyRound, UserRound } from "lucide-react";
import { BrandFigure } from "./BrandMark";
import styles from "../home.module.css";

export default function Navbar() {
  return (
    <header>
      <div className={styles.masthead}>
        <a href="#top" className={styles.logo} aria-label="StemHub, accueil">
          <span className={styles.symbol}>
            <BrandFigure notesClassName="text-orange-500" />
          </span>
          <span>
            <b>Stem<span>Hub</span><sup>®</sup></b>
            <small>Solutions pour la production musicale</small>
          </span>
        </a>
        <div className={styles.utilities}>
          <Link href="/login"><KeyRound size={15} aria-hidden />Connexion</Link>
          <Link href="/register"><UserRound size={15} aria-hidden />Créer un compte</Link>
          <span>Français</span>
        </div>
      </div>
      <nav className={styles.menu} aria-label="Navigation principale">
        <a href="#top" aria-current="page"><House size={15} fill="currentColor" aria-hidden />Accueil</a>
        <a href="#features">Fonctionnalités</a>
        <a href="#how">Mode d’emploi</a>
        <a href="#pricing">Tarifs</a>
        <Link href="/beta">Programme bêta</Link>
        <a href="#faq">FAQ</a>
      </nav>
    </header>
  );
}
