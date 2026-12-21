import Link from "next/link";
import { Plus } from "lucide-react";
const plans = [
    {
        name: "Solo",
        price: "0",
        features: ["3 projets", "500\u00a0Mo de stockage", "Historique sur 30\u00a0jours", "Plugin FL Studio et Ableton Live"],
    },
    {
        name: "Pro",
        price: "12",
        features: [
            "Projets illimités",
            "50\u00a0Go de stockage",
            "Historique illimité",
            "Branches et pull requests",
            "Jusqu’à 5\u00a0collaborateurs",
            "Support prioritaire",
        ],
    },
    {
        name: "Studio",
        price: "39",
        features: [
            "Tout le plan Pro",
            "Stockage et membres illimités",
            "SSO et permissions",
            "API et webhooks",
            "Interlocuteur dédié",
        ],
    },
];

export default function Pricing() {
    return (
        <section id="pricing" className="frame rates">
            <div>
                <div className="eyebrow">
                    <span>03</span> Tarifs
                </div>
                <h2>
                    Ta session,
                    <br />à ton échelle.
                </h2>
                <p>La bêta est gratuite. Voici les formules prévues pour la suite.</p>
                <Link className="text-link" href="/beta">
                    Demander un accès <span>↗</span>
                </Link>
            </div>
            <div className="plans">
                {plans.map((plan) => (
                    <details name="plans" key={plan.name}>
                        <summary>
                            {plan.name}
                            <span>
                                {plan.price} € <small>/ mois</small>
                            </span>
                            <Plus size={21} />
                        </summary>
                        <ul>
                            {plan.features.map((feature) => (
                                <li key={feature}>{feature}</li>
                            ))}
                        </ul>
                    </details>
                ))}
            </div>
        </section>
    );
}
