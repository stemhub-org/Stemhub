import styles from "../home.module.css";

const steps = [
  ["Installation", "Ouvrez l’application StemHub et sélectionnez votre fichier de projet FL Studio."],
  ["Sauvegarde", "Enregistrez une première version et décrivez vos modifications en quelques mots."],
  ["Variantes", "Créez une branche pour essayer un autre arrangement sans modifier l’original."],
  ["Validation", "Examinez les propositions de vos collaborateurs et intégrez celles que vous retenez."],
];

export default function HowItWorks() {
  return (
    <section id="how">
      <h2>StemHub en quatre étapes</h2>
      <ol className={styles.steps}>
        {steps.map(([title, description]) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
