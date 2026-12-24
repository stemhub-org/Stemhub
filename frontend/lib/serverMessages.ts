/** The backend answers in English; these are the answers a person can meet on screen. */
const FRENCH: Readonly<Record<string, string>> = {
    // account
    "Incorrect email or password": "Email ou mot de passe incorrect.",
    "Incorrect password": "Mot de passe incorrect.",
    "L'ancien mot de passe est incorrect": "L’ancien mot de passe est incorrect.",
    "Username already taken": "Ce nom d’utilisateur est déjà pris.",
    "Username contains invalid characters": "Ce nom d’utilisateur contient des caractères non autorisés.",
    "Email already registered": "Cet email a déjà un compte.",
    "Cet email est déjà pris": "Cet email est déjà pris.",
    "C'est déjà votre adresse email": "C’est déjà ton adresse email.",
    "The username you typed does not match your account": "Le nom d’utilisateur saisi n’est pas celui de ton compte.",
    "Your Google email address is not verified": "Ton adresse email Google n’est pas vérifiée.",
    "You must accept the Terms of Service and the Privacy Policy":
        "Accepte les conditions et la politique de confidentialité pour continuer.",
    "You must accept the Privacy Policy to join the beta": "Accepte la politique de confidentialité pour rejoindre la bêta.",
    "This link no longer works. Ask for a new one.": "Ce lien ne marche plus. Demande-en un autre.",
    "Passwords can't be reset by email yet.": "Le mot de passe ne peut pas encore être changé par email.",
    "This sign-in has expired. Try again from the app.": "Cette connexion a expiré. Recommence depuis l’app.",
    "Admin privileges required": "Cette page est réservée aux admins.",
    "Cannot deactivate your own account": "Tu ne peux pas désactiver ton propre compte.",
    "Cannot change your own admin status": "Tu ne peux pas changer ton propre rôle d’admin.",
    "Not Found": "Introuvable.",
    "Not found": "Introuvable.",
    // projects
    "User not found": "Ce compte n’existe pas.",
    "Project not found": "Ce projet n’existe pas, ou tu n’y as pas accès.",
    "Branch not found": "Cette variante n’existe plus.",
    "Branch not found in project": "Cette variante n’existe plus.",
    "Version not found": "Cette version n’existe plus.",
    "Version not found in branch": "Cette version n’existe plus dans cette variante.",
    "Version not found on this branch": "Cette version n’existe plus dans cette variante.",
    "Some files of the source version are no longer available": "Des fichiers de cette version ne sont plus disponibles.",
    "Only its author, the project owner or an Admin can edit a version": "Seules la personne qui l’a enregistrée, celle à qui appartient le projet ou un admin peuvent modifier une version.",
    "A branch with no version of its own yet starts from this version": "Une variante encore vide part de cette version.",
    "The project model is temporarily unavailable. Retry shortly.": "Le projet ne peut pas être lu pour l’instant. Réessaie dans un moment.",
    "First version on this branch.": "Première version de cette variante.",
    "The project file of this version is missing from storage.": "Le fichier de projet de cette version est introuvable.",
    "This version has no project file to read.": "Cette version n’a pas de fichier de projet à lire.",
    "File not found": "Ce fichier est introuvable.",
    "Collaborator not found": "Cette personne ne fait pas partie du projet.",
    "User is already a collaborator": "Cette personne fait déjà partie du projet.",
    "Cannot add yourself as a collaborator": "Le projet est déjà à toi.",
    "Unsupported preview audio format": "Ce format audio n’est pas pris en charge.",
    "Uploaded preview must include a filename": "Le fichier audio doit avoir un nom.",
    // proposals
    "Pull request not found": "Cette proposition n’existe plus.",
    "Pull request is already OPEN": "Cette proposition est déjà ouverte.",
    "Pull request is already MERGED": "Cette proposition est déjà acceptée.",
    "Pull request is already CLOSED": "Cette proposition est déjà refusée.",
    "An open pull request already exists for these branches": "Une proposition est déjà ouverte pour cette variante.",
    "Source and target branches must differ": "Choisis deux variantes différentes.",
    "The source or target branch was deleted": "L’une des deux variantes a été supprimée.",
    "The source branch has no version to promote": "Cette variante n’a pas encore de version à proposer.",
    "The source branch has new versions since you reviewed the changes: review them before accepting":
        "La variante a de nouvelles versions depuis ta lecture. Regarde les changements avant d’accepter.",
    "The target branch has new versions since this pull request was opened: open a new pull request to review them":
        "Le morceau a changé depuis cette proposition. Ouvre une nouvelle proposition pour comparer.",
    "Only the project owner or an Admin can accept a pull request": "Seule la personne à qui appartient le projet, ou un admin, peut accepter une proposition.",
    "Only an open pull request has a diff": "Les changements ne s’affichent que pour une proposition ouverte.",
    "Only FL Studio versions can be compared": "Seules les versions FL Studio peuvent être comparées.",
    "This version has no project file to compare.": "Cette version n’a pas de fichier de projet à comparer.",
    "base_version_id and target_version_id must be different": "Choisis deux versions différentes.",
    // community
    "You can't follow yourself.": "Tu ne peux pas te suivre toi-même.",
    "Challenge not found": "Ce défi n’existe plus.",
    "Event not found": "Cet événement n’existe plus.",
    "Cannot register for past event": "Cet événement est déjà passé.",
    "Already joined this challenge": "Tu participes déjà à ce défi.",
    "Already registered for this event": "Tu es déjà inscrit à cet événement.",
};

const VALIDATION_PREFIX = /^Value error, /;
// e.g. "Too many data exports. Try again in 40 minutes."
const TOO_MANY = /^Too many .* Try again in (\d+|a|an) (second|minute|hour)s?\.$/;
const UNITS: Readonly<Record<string, string>> = { second: "s", minute: "min", hour: "h" };

/** The server's answer in French; an answer without a translation is shown as it came. */
export function serverMessage(detail: string): string {
    const wait = TOO_MANY.exec(detail);
    if (wait) return `Trop d’essais. Réessaie dans ${/^\d/.test(wait[1]) ? wait[1] : 1}\u00a0${UNITS[wait[2]]}.`;
    return FRENCH[detail.replace(VALIDATION_PREFIX, "")] ?? detail;
}
