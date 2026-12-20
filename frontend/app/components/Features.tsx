import styles from "../home.module.css";

const features = [
  {
    icon: "history",
    title: "Historique des versions",
    text: "Enregistrez chaque étape de votre projet. Vous pouvez restaurer une ancienne version dans une copie séparée à tout moment.",
  },
  {
    icon: "team",
    title: "Travail collaboratif",
    text: "Invitez d’autres musiciens à travailler sur le même morceau. Chacun dispose de sa propre branche pour tester ses idées.",
  },
  {
    icon: "mixer",
    id: "product",
    title: "Comparaison des mixages",
    text: "Comparez deux versions de votre projet FL Studio pour repérer les effets ajoutés, supprimés ou modifiés sur chaque piste.",
  },
  {
    icon: "lock",
    title: "Contrôle des accès",
    text: "Décidez qui peut accéder à vos projets privés. Gérez les invitations et les droits de vos collaborateurs depuis votre espace personnel.",
  },
];

export default function Features() {
  return (
    <section id="features" className={styles.features}>
      <h2>Les fonctionnalités de StemHub</h2>
      {features.map(({ title, text, icon, id }) => (
        <article key={title} className={styles[icon]} id={id}>
          <div>
            <h3>{title}</h3>
            <p>{text}</p>
            {id === "product" && (
              <details className={styles.example}>
                <summary>Voir un exemple de comparaison</summary>
                <ul>
                  <li><b>Lead</b> · Ajout d’une réverbération en position 2</li>
                  <li><b>Hats</b> · Suppression du délai en position 1</li>
                  <li><b>Drum Bus</b> · Réduction de moitié du réglage dry/wet</li>
                </ul>
              </details>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
