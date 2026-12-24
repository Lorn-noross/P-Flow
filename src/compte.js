// « Supprimer mon compte » (patch 15). Chargé à la demande (import() depuis main.js) : rien au démarrage.
// Tout se fait sur le compte de la personne (`S.user.uid`), jamais sur le foyer partagé qu'elle a ouvert (`cuid()`).
// Ordre, pour ne jamais laisser une moitié de compte :
//   1. preuve que c'est elle (fenêtre Google ou mot de passe : Firebase refuse sinon de supprimer un compte) ;
//   2. essai sans dégât (chercher ses messages, retirer sa demande d'accès) : si les règles du serveur sont d'avant le patch 15, tout s'arrête là ;
//   3. point de non-retour noté sur l'appareil AVANT le premier effacement (`pf-suppr-<uid>` = 1) : si l'appli se coupe,
//      elle finit toute seule à la connexion suivante (`reprendre`), en relisant ce qui reste ;
//   4. les personnes invitées perdent l'accès, puis tout le compte est effacé (opérations, puis réglages), avec ses
//      invitations, idées, voix, messages et suivi (= 2) ;
//   5. dernier passage (un autre appareil a pu écrire entre-temps), son accès, puis le compte Firebase (= 3 : demandé),
//      puis l'appareil.
// Règles : firestore.rules ; tentatives d'intrusion : tests/securite/regles.mjs, partie 11 ; scénario `Patch15`.
import { EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, deleteUser } from 'firebase/auth';
import { collection, doc, query, where, getDocsFromServer, deleteDoc, writeBatch, terminate, clearIndexedDbPersistence } from 'firebase/firestore';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const LOT = 400, NB = '\u00a0';
export const cle = uid => 'pf-suppr-' + uid;

// c : ce que main.js prête (base, état, lecture du compte, petites fonctions d'affichage).
export function creer(c) {
  const { db, S, PT, $, esc, isNative, lsGet, lsSet, joinFr, authErr, needNet, blocked, openPanel, layerOpen, riseIn, readAccount, backupFrom, saveBackupFile, bkName, BK, erPlan, erTxt, accepte, fermer, couper, nettoyer, OFFLINE_MSG } = c;
  const SP = { busy: false, req: 0 };
  const google = u => u.providerData.some(p => p.providerId === 'google.com');
  const mail = u => (u.email || '').toLowerCase();
  const dit = m => { const e = $('#sp-error'); if (e) e.textContent = m; };
  const sur = () => { const i = $('#sp-confirm'); return !!i && i.value.trim().toUpperCase() === 'SUPPRIMER'; };
  // Sans réseau, Firestore attend au lieu d'échouer : au bout de 20 s, on le dit.
  const attend = p => { let t; return Promise.race([p, new Promise((r, rej) => { t = setTimeout(() => rej({ code: 'unavailable' }), 20000); })]).finally(() => clearTimeout(t)); };
  async function effacer(refs) { for (let k = 0; k < refs.length; k += LOT) { const b = writeBatch(db); refs.slice(k, k + LOT).forEach(r => b.delete(r)); await attend(b.commit()); } }
  // Tout ce qui reste dans son compte, relu sur le serveur : opérations d'abord, réglages en dernier.
  async function vider(uid) {
    const acc = await attend(readAccount(uid)), L = erPlan(acc, 'tout', '').del.map(([col, d]) => doc(db, 'users', uid, col, d.id));
    if (acc.st.exists()) L.push(doc(db, 'users', uid, 'meta', 'settings'));
    await effacer(L);
  }
  const trouver = (col, champ, v) => attend(getDocsFromServer(query(collection(db, col), where(champ, '==', v)))).then(s => s.docs.map(d => doc(db, col, d.id)));

  /* ----- la fenêtre ----- */
  function html(acc, u) {
    const st = acc.st.exists() ? acc.st.data() : {}, membres = (st.foyer && st.foyer.membres) || {}, sv = st.sauvegarde || {};
    const invites = PT.envoyes.map(x => (membres[x.membre] && membres[x.membre].nom) || x.email), chez = PT.recus.filter(accepte).map(x => x.nom).filter(Boolean);
    return '<p>Seront effacés pour toujours' + NB + ': <b>ton compte, ' + esc(erTxt(erPlan(acc, 'tout', '').del, true)) + '</b>.</p>' +
      (invites.length ? '<p class="hint"><b>' + esc(joinFr(invites)) + '</b> ' + (invites.length > 1 ? 'n\'auront' : 'n\'aura') + ' plus accès à ton foyer.</p>' : '') +
      (chez.length ? '<p class="hint">Le foyer de <b>' + esc(joinFr(chez)) + '</b> reste intact' + NB + ': tu n\'y auras plus accès.</p>' : '') +
      (sv.drive || sv.derniere ? '<p class="hint">Tes copies sur Google Drive restent chez toi.</p>' : '') +
      '<div><button type="button" class="btn ghost block" data-act="sp-copie">Enregistrer une copie avant</button></div><p class="hint" id="sp-lien" hidden></p>' +
      '<div class="field"><label class="field-label" for="sp-confirm">Tape SUPPRIMER pour confirmer</label><input class="input" id="sp-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SUPPRIMER"></div>' +
      (google(u) ? '' : '<div class="field"><label class="field-label" for="sp-pass">Ton mot de passe</label><input class="input" id="sp-pass" type="password" autocomplete="current-password"></div>') +
      '<p class="error" id="sp-error" role="alert"></p>' +
      '<div><button type="button" class="btn danger armed block" data-act="sp-go" disabled>Supprimer mon compte</button></div>' +
      (google(u) ? '<p class="hint">Google te demandera de confirmer que c\'est toi.</p>' : '');
  }
  async function open() {
    const u = S.user; if (!u || SP.busy || blocked() || needNet()) return;
    if (S.isOwner) { openPanel('Supprimer mon compte', '<p>Ce compte gère les accès de tout le monde' + NB + ': il ne se supprime pas ici.</p>'); return; }
    const req = ++SP.req;
    openPanel('Supprimer mon compte', '<div id="sp-body" class="panel-body"><p class="hint">Chargement…</p></div>');
    let h;
    try { h = html(await attend(readAccount(u.uid)), u); }
    catch (e) { h = '<p class="error">' + (e && (e.message === OFFLINE_MSG || e.code === 'unavailable') ? OFFLINE_MSG : 'Lecture impossible pour le moment. Réessaie.') + '</p>'; }
    const box = $('#sp-body'); if (req !== SP.req || !box || !layerOpen()) return;
    box.innerHTML = h; riseIn(box);
  }
  const saisie = () => { const b = $('[data-act="sp-go"]'); if (b && !SP.busy) b.disabled = !sur(); };
  async function copie(btn) {
    if (SP.busy || needNet()) return;
    btn.disabled = true; btn.textContent = 'Copie en cours…'; dit('');
    try {
      const lien = await saveBackupFile(JSON.stringify(backupFrom(await attend(readAccount(S.user.uid))), null, 1), bkName());
      btn.textContent = lien ? 'Copie lancée' : 'Copie enregistrée';
      const l = $('#sp-lien'); if (lien && l && BK.link) { l.hidden = false; l.innerHTML = 'Rien reçu' + NB + '? <a class="link" href="' + BK.link.url + '" download="' + esc(BK.link.name) + '">Touche ici</a>.'; }
    } catch (e) { btn.textContent = 'Enregistrer une copie avant'; if (!e || e.code !== 'CANCELED') dit('La copie a échoué. Réessaie.'); }
    btn.disabled = false;
  }

  /* ----- la suppression ----- */
  // La fenêtre Google exige le clic : la preuve est demandée tout de suite, avant tout `await`.
  function preuve(u) {
    if (!google(u)) return reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, $('#sp-pass').value));
    if (isNative) return FirebaseAuthentication.signInWithGoogle().then(r => {
      const t = r && r.credential && r.credential.idToken; if (!t) throw new Error('jeton');
      return reauthenticateWithCredential(u, GoogleAuthProvider.credential(t));
    });
    const g = new GoogleAuthProvider(); g.setCustomParameters({ login_hint: u.email });
    return reauthenticateWithPopup(u, g);
  }
  function erreur(e, etape, u) {
    const code = String((e && e.code) || ''), rien = ' Rien n\'a été effacé.';
    if (etape === 'preuve') {
      if (/user-mismatch/.test(code)) return 'Choisis le compte ' + u.email + '.' + rien;
      if (/invalid-credential|wrong-password/.test(code)) return 'Mot de passe incorrect.' + rien;
      return ((/^auth\//.test(code) && authErr(e)) || 'Annulé.') + rien;
    }
    return (code === 'permission-denied' ? 'Pas encore possible' + NB + ': réessaie plus tard.' : 'Pas de connexion internet.') + rien;
  }
  async function go(btn) {
    const u = S.user; if (!u || SP.busy || blocked() || needNet()) return;
    if (!sur()) return dit('Tape SUPPRIMER pour confirmer.');
    if (!google(u) && !$('#sp-pass').value) return dit('Tape ton mot de passe.');
    SP.busy = true; btn.disabled = true; btn.textContent = 'Confirmation…'; dit('');
    let etape = 'preuve';
    try {
      await preuve(u);
      if (S.user !== u) throw new Error('compte changé');
      etape = 'essai'; btn.textContent = 'Suppression…';
      await trouver('problemes', 'uid', u.uid); await attend(deleteDoc(doc(db, 'demandes', mail(u))));
      if (S.user !== u || !btn.isConnected || !layerOpen()) throw new Error('fenêtre fermée'); // refermée avant le début : rien n'est effacé
      etape = 'efface'; fermer(); lsSet(cle(u.uid), '1');
      await finir(u);
    } catch (e) {
      SP.busy = false;
      if (etape === 'efface') return couper(u); // un nouvel essai tout de suite, sinon à la prochaine connexion
      dit(erreur(e, etape, u));
      btn.textContent = 'Supprimer mon compte'; btn.disabled = !sur();
    }
  }
  // Points 5 et suivants. Chaque suppression peut être refaite sans dégât : c'est ce qui permet de reprendre.
  async function finir(u) {
    const uid = u.uid, email = mail(u), un = (...p) => doc(db, ...p);
    if (!/^[23]$/.test(lsGet(cle(uid)))) {
      await effacer(await trouver('partages', 'de', uid));
      await vider(uid);
      const L = [].concat(...await Promise.all([trouver('partages', 'email', email), trouver('suggestions', 'uid', uid), trouver('problemes', 'uid', uid)]));
      (await attend(getDocsFromServer(collection(db, 'idees')))).docs.forEach(d => L.push(un('idees', d.id, 'votes', uid)));
      ['android', 'pc', 'iphone', 'mobile'].forEach(p => L.push(un('stats', uid + '_' + p)));
      L.push(un('administrateurs', email), un('demandes', email));
      await effacer(L);
      lsSet(cle(uid), '2');
    }
    const deja = lsGet(cle(uid)) === '3';
    if (!deja) {
      try { await vider(uid); } catch (e) { if (!e || e.code !== 'permission-denied') throw e; } // refusé : l'accès est déjà retiré
      await attend(deleteDoc(un('allowlist', email))); // plus d'accès : un autre appareil encore ouvert ne peut plus rien écrire
      lsSet(cle(uid), '3');
    }
    try { await attend(deleteUser(u)); } catch (e) {
      const code = String((e && e.code) || '');
      if (/requires-recent-login/.test(code)) lsSet(cle(uid), '2'); // pas supprimé : à refaire après la reconnexion
      // Déjà demandé, réponse perdue : le compte n'existe plus, et Firebase le dit par « session expirée ».
      if (!deja || !/user-token-expired|user-not-found/.test(code)) throw e;
    }
    if (isNative) { try { await FirebaseAuthentication.signOut(); } catch (e) { /* pas de session Google native */ } }
    // L'appareil : la copie locale de la base (hors ligne) et les réglages au nom de ce compte.
    try { await attend(terminate(db).then(() => clearIndexedDbPersistence(db))); } catch (e) { /* autre onglet ouvert : vidée à sa fermeture par le navigateur */ }
    nettoyer(uid);
  }
  // Suppression coupée en route (appli fermée, réseau perdu) : reprise à la connexion suivante.
  const reprendre = u => finir(u);
  return { open, saisie, copie, go, reprendre };
}
