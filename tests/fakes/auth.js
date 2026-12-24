// Fausse authentification Firebase, utilisée UNIQUEMENT par les tests.
// Connecte automatiquement un compte fictif à l'email vérifié
// (sauf si window.__PFLOW_NO_USER__ est vrai : écran de connexion).
const USER = {
  uid: 'uid-test',
  email: 'test@example.invalid',
  emailVerified: true,
  providerData: [{ providerId: 'google.com' }],
  getIdToken: async () => 'jeton-de-test',
};

export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
export const browserPopupRedirectResolver = {};
export function initializeAuth() { return { currentUser: null }; }
let dire = () => {};
export function onAuthStateChanged(auth, cb) {
  if (window.__PFLOW_PASS__) USER.providerData = [{ providerId: 'password' }];
  dire = u => setTimeout(() => { auth.currentUser = u; cb(u); }, 0);
  window.__PFLOW_ENTRER__ = () => dire(USER); // patch 15 : connexion réussie
  dire(window.__PFLOW_NO_USER__ || sessionStorage.getItem('faux-parti') ? null : USER);
  return () => {};
}
export class GoogleAuthProvider { static credential(t) { return { google: t }; } setCustomParameters() {} }
export class EmailAuthProvider { static credential(email, pass) { return { email, pass }; } }
// Patch 15 : suppression du compte. `__PFLOW_PASS__` = le bon mot de passe ; `__PFLOW_PREUVE__` = erreur à simuler
// (fenêtre Google fermée, autre compte choisi) ; `__PFLOW_ANCIEN__` = connexion trop ancienne pour supprimer.
const preuve = async cred => {
  if (window.__PFLOW_ATTENTE_PREUVE__) await window.__PFLOW_ATTENTE_PREUVE__;
  const e = window.__PFLOW_PREUVE__; if (e) throw Object.assign(new Error(e), { code: e });
  if (cred && 'pass' in cred && cred.pass !== window.__PFLOW_PASS__) throw Object.assign(new Error('non'), { code: 'auth/invalid-credential' });
  window.__PFLOW_FRAIS__ = true;
};
export const reauthenticateWithPopup = (u, p) => preuve(p);
export const reauthenticateWithCredential = (u, cred) => preuve(cred);
export async function deleteUser() {
  if (window.__PFLOW_ANCIEN__ && !window.__PFLOW_FRAIS__) throw Object.assign(new Error('ancien'), { code: 'auth/requires-recent-login' });
  // Réponse perdue : le compte est bien supprimé, mais l'appli ne le sait pas ; au deuxième essai, Firebase ferme la session.
  if (window.__PFLOW_PERDUE__ === 1) { window.__PFLOW_PERDUE__ = 2; throw Object.assign(new Error('réseau'), { code: 'auth/network-request-failed' }); }
  sessionStorage.setItem('faux-parti', JSON.stringify(window.__PFLOW_DB__.dump())); // l'état du serveur survit au rechargement de la page
  dire(null);
  if (window.__PFLOW_PERDUE__ === 2) { await new Promise(r => setTimeout(r, 30)); throw Object.assign(new Error('session'), { code: 'auth/user-token-expired' }); }
}

const off = async () => { throw Object.assign(new Error('Désactivé dans les tests'), { code: 'auth/test' }); };
export const signInWithEmailAndPassword = off;
export const createUserWithEmailAndPassword = off;
export const signInWithPopup = off;
export const signInWithCredential = off;
export const sendEmailVerification = async () => {};
export const sendPasswordResetEmail = async () => {};
export const signOut = async () => dire(null);
export const reload = async () => {};
