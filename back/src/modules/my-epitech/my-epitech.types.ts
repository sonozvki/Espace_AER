/** Fichier sans import : importé tel quel par le front via `@back/modules/my-epitech/my-epitech.types`. */

export type MyEpitechStatus = {
  connected: boolean;
  /** Login extrait du JWT (ex. prenom.nom@epitech.eu) */
  login: string | null;
  /** Expiration de l'access token actuel (6h), renouvelé automatiquement si `refreshable` */
  expiresAt: string | null;
  /** true si un refresh token est stocké */
  refreshable: boolean;
};

/** Activité my.epitech où l'utilisateur est intervenant (défense, exam, pitch…) */
export type MyActivity = {
  id: number;
  title: string;
  unitCode: string;
  unitName: string | null;
  start: string;
  end: string;
  rooms: string[];
  registrationsCount: number;
  isExam: boolean;
  /** Autres intervenants de la session (prénom nom) */
  coInstructors: string[];
};
