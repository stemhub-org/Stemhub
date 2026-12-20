import Link from "next/link";
import { ArrowUp } from "lucide-react";
import styles from "../home.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div>
        <span>© 2026 StemHub. Tous droits réservés.</span>
        <Link href="/privacy">Confidentialité</Link>
        <Link href="/terms">Conditions d’utilisation</Link>
      </div>
      <a href="#top">Haut de page <ArrowUp size={13} aria-hidden /></a>
    </footer>
  );
}
