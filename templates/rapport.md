# Rapport de session [QA-xxxx]

Persona · mission · comportement · date · durée · nombre d'actions · domaine

## Verdict
Mission **atteinte / partielle / abandonnée**, en deux phrases. Ce qui a décidé du résultat.

## Parcours
Les étapes réellement suivies, dans l'ordre, avec les détours et erreurs de la persona (lignes du journal, captures clés).

## Données créées, modifiées, supprimées
| Op | Objet (nom exact) | Voulu par la mission ? | Vérifié à l'écran | Vérifié en base |
|---|---|---|---|---|
Résultat de `snapshot_diff` (avant/après): l'écart correspond-il exactement à la liste de la mission ? Tout écart en trop ou manquant est détaillé.

## État rencontré
Ce que l'instance contenait au départ: volumes, restes de sessions précédentes, doublons, écarts avec ce que décrit le seed. Comment l'agent l'a constaté.

## Impact de l’état sur la mission
L'état a-t-il gêné (pagination, collision de noms, objet manquant, compte dont le mot de passe avait changé) ? Comment l'agent a-t-il contourné ? Cela aurait-il gêné un vrai utilisateur ?

## Frictions
Liste: où, ce qui gêne, pourquoi, preuve, gravité (faible / moyenne / forte).

## Bugs et incohérences
Un bloc par bug (le rapport est refusé sinon). Sans bug: « Aucun bug constaté. »

### <titre court> (mineur / majeur / bloquant)
- **Compte**: clé du seed utilisée (`nouvel-arrivant`…), rôle; jamais le mot de passe
- **URL de départ**: l'URL complète où le développeur doit se placer, déjà connecté avec ce compte (`https://app.dev.mairie360-eip.fr/messagerie`)
- **Étapes pour reproduire**:
  1. action précise (bouton, champ, valeur saisie)
  2. …
- **Attendu**: ce qui aurait dû se passer
- **Observé**: ce qui s'est passé (message exact, URL, réponse), lignes du journal
- **Captures**: `reports/<session>/<nn>-<sujet>.png` (au moins une, prise au moment du bug; une avant / après si utile)
- **Vérification dans le code**: **confirmé** / **non retrouvé** / **artefact probable** — dépôt, `fichier:ligne`, ce que le code fait et pourquoi il donne (ou non) ce comportement. « non vérifié » si le code n'est pas disponible.

## Évaluation de l’utilisabilité
Tableau de `rubric.md`: note de 1 à 5 par critère, une phrase et une preuve chacun.

## Limites de l’évaluation
Ce qui n'a pas été vérifié (pas d'accès base, e-mail non reçu à temps…), ce que la persona ne pouvait pas savoir, ce qu'un autre profil trouverait différemment.

## Suggestions
Pour l'équipe de développement, classées par impact: correctif, amélioration d'écran, mission supplémentaire à écrire.
