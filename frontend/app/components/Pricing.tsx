import Link from "next/link";
import { ChevronRight } from "lucide-react";
import styles from "../home.module.css";

const plans = [
  {
    name: "Solo",
    price: 0,
    features: ["3 projets", "500 Mo de stockage", "Historique sur 30 jours", "Application pour Mac et Windows"],
    cta: "Créer un compte gratuit",
  },
  {
    name: "Pro",
    price: 12,
    features: [
      "Projets et historique illimités",
      "50 Go de stockage",
      "Branches et demandes de fusion",
      "Jusqu’à 5 collaborateurs",
      "Assistance prioritaire",
    ],
    cta: "Essai gratuit de 14 jours",
  },
  {
    name: "Studio",
    price: 39,
    features: [
      "Toutes les fonctions Pro",
      "Stockage et membres illimités",
      "SSO et gestion des permissions",
      "API et webhooks",
      "Interlocuteur dédié",
    ],
    cta: "Créer un compte Studio",
  },
];

export default function Pricing() {
  return (
    <section id="pricing">
      <h2>Nos formules et tarifs</h2>
      <div className={styles.plans}>
        {plans.map((plan) => (
          <article key={plan.name}>
            <h3>{plan.name} <span>{plan.price} € / mois</span></h3>
            <ul>
              {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
            </ul>
            <Link href="/register" className={styles.button}>
              {plan.cta}<ChevronRight size={15} strokeWidth={3} aria-hidden />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
