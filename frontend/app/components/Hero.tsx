import Link from "next/link";
import { ChevronsRight, CirclePlay } from "lucide-react";
import styles from "../home.module.css";

export default function Hero() {
  return (
    <section className={styles.hero}>
      <h1>La gestion de versions<br />pour vos <span>projets audio</span></h1>
      <p>
        Retrouvez chaque version de vos projets <strong>FL Studio</strong> et partagez vos sessions avec d’autres musiciens.
      </p>
      <div className={styles.actions}>
        <Link href="/beta" className={styles.primary}>
          Rejoindre la bêta <ChevronsRight size={21} strokeWidth={3} aria-hidden />
        </Link>
        <a href="#how"><CirclePlay size={16} aria-hidden />Comment ça marche&nbsp;?</a>
      </div>
    </section>
  );
}
