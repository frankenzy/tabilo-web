/** Spec 070 : un numéro n'ouvre qu'un essai ; chaque suite s'inscrit avec le sien. */
export const uniquePhone = () => `07${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
