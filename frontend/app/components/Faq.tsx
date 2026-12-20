import Link from "next/link";
import styles from "../home.module.css";

export default function Faq() {
  return (
    <section className={styles.faq} id="faq">
      <h2>Questions fréquentes</h2>
      <details>
        <summary>Comment participer à la bêta&nbsp;?</summary>
        <p>
          Remplissez le <Link href="/beta">formulaire de préinscription</Link> en indiquant votre
          logiciel de production. L’équipe contactera les testeurs retenus par e-mail.
        </p>
      </details>
      <details>
        <summary>Comment retrouver un ancien mixage&nbsp;?</summary>
        <p>
          Ouvrez l’historique du projet dans l’application et sélectionnez la version à restaurer.
          StemHub crée une copie distincte pour que vous puissiez conserver le mixage actuel.
        </p>
      </details>
      <details>
        <summary>Dois-je envoyer une archive à chaque modification&nbsp;?</summary>
        <p>
          Une fois invités, vos collaborateurs peuvent récupérer les versions enregistrées depuis
          le projet partagé. Vous n’avez plus besoin d’échanger des fichiers ZIP.
        </p>
      </details>
    </section>
  );
}
