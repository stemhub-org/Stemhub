import Link from "next/link";
import { ChevronRight } from "lucide-react";
import styles from "../home.module.css";

export default function Sidebar() {
  return (
    <aside className={styles.sidebar}>
      <section>
        <h2>Programme bêta</h2>
        <div className={styles.beta}>
          <div className={styles.box} aria-hidden="true">
            <b>Stem<span>Hub</span></b>
            <small>Édition bêta</small>
          </div>
          <div>
            <h3>Printemps 2027</h3>
            <p>Faites partie des premiers à tester l’application StemHub.</p>
            <Link href="/beta" className={styles.button}>
              Se préinscrire <ChevronRight size={15} strokeWidth={3} aria-hidden />
            </Link>
          </div>
        </div>
      </section>
      <section>
        <h2>Compatibilité</h2>
        <ul className={styles.software}>
          <li><span className={styles.fruit} aria-hidden />FL Studio <small>.flp</small></li>
          <li><span className={styles.live} aria-hidden />Ableton Live <small>.als</small></li>
        </ul>
        <p className={styles.compatibility}>
          La bêta est prévue pour FL Studio. La prise en charge d’Ableton Live est à l’étude.
        </p>
      </section>
    </aside>
  );
}
