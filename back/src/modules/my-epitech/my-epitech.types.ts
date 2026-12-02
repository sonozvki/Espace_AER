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
