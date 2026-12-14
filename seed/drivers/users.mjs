import { cfg, mailboxAlias } from '../../harness/config.mjs';
import { findUserByEmail, must } from '../../harness/seedapi.mjs';

/**
 * Comptes. Clé naturelle: la clé du seed, qui donne l'adresse (alias de la boîte de test: les e-mails arrivent bien).
 * Additif: crée ce qui manque, corrige nom/prénom. Ne supprime jamais rien.
 * Un seul rôle par compte (la base n'en accepte qu'un et en attribuer un autre remplace le précédent): le seed remet
 * le rôle du fichier si le compte en a un autre, et n'appelle rien s'il l'a déjà.
 * Le mot de passe (QA_SEED_PASSWORD, 12 caractères minimum) n'est posé qu'à la création: le BFF n'a pas de route
 * d'administration pour le changer ensuite.
 */
export const name = 'users';

export const emailOf = (key) => mailboxAlias(`seed-${key}`);

export async function sync(ctx, items, { dryRun }) {
  const report = [];
  ctx.users = new Map();
  for (const item of items) {
    // Un seul rôle par compte: l'ancienne forme `roles: [...]` en donnait plusieurs, que la base remplaçait l'un par l'autre.
    if (item.roles !== undefined) throw new Error(`seed/data/users.yaml, ${item.key}: \`roles\` n'existe plus, utiliser \`role: <nom>\` (un seul rôle par compte)`);
    const email = emailOf(item.key);
    let user = await findUserByEmail(email);
    if (!user) {
      report.push({ op: 'create', key: item.key, detail: email });
      if (dryRun) { ctx.users.set(item.key, { id: null, roles: [] }); continue; }
      await must('POST', '/admin/users', {
        email,
        first_name: item.first_name,
        last_name: item.last_name,
        password: cfg.seedPassword,
        ...(item.phone ? { phone_number: item.phone, phone_country: item.phone_country ?? 'FR' } : {}),
      });
      user = await findUserByEmail(email);
      if (!user) throw new Error(`Compte créé mais introuvable: ${email}`);
    } else {
      const drift = user.first_name !== item.first_name || user.last_name !== item.last_name;
      report.push({ op: drift ? 'update' : 'ok', key: item.key, detail: drift ? 'nom/prénom' : undefined });
      if (drift && !dryRun) await must('PATCH', `/admin/users/${user.id}`, { first_name: item.first_name, last_name: item.last_name });
    }
    if (!user) continue;
    ctx.users.set(item.key, user);
    if (!item.role) continue;
    const current = (user.roles ?? []).map((r) => r.name);
    if (current.length === 1 && current[0].toLowerCase() === item.role.toLowerCase()) continue;
    const role = ctx.roles?.get(item.role.toLowerCase());
    if (!role) { report.push({ op: 'warn', key: item.key, detail: `rôle inconnu: ${item.role}` }); continue; }
    report.push({ op: 'update', key: item.key, detail: `rôle ${current.join(', ') || 'aucun'} → ${item.role}` });
    if (!dryRun) await must('POST', `/admin/users/${user.id}/roles`, { role_id: role.id });
  }
  return report;
}
