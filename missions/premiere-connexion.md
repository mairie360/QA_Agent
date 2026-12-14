# Premier jour: se connecter et prendre ses repères

**Persona**: `personas/nouvel-arrivant.md`
**Objectif métier**: « Je reçois mes identifiants: je me connecte pour la première fois, je choisis mon mot de passe et je regarde ce que je peux faire. »

## Contexte
Il connaît son adresse e-mail et un mot de passe provisoire. Il veut aussi trouver un collègue de son choix (le chef du service Finances) pour se présenter.
Après le changement de mot de passe, Login propose une passkey (« Plus tard » suffit) et `app` ouvre une visite guidée à la première arrivée: ils font partie du parcours.

## Données à produire
| Op | Objet | Description | Critère de réussite |
|---|---|---|---|
| modifier | Son propre mot de passe | Remplacer le mot de passe provisoire par un nouveau choisi par la persona (fort, jamais écrit dans le journal ni le rapport) | la connexion suivante avec le nouveau mot de passe fonctionne ; l'ancien est refusé ; hash modifié en base ; une session ouverte |

## Ce qui fait réussir la mission
Connexion réussie, mot de passe changé, la persona sait dire où elle est et a trouvé le responsable des Finances **par l'interface**.
Si aucun écran ne permet de savoir qui dirige les Finances, c'est un résultat de la mission (friction « introuvable pour un User »), pas une raison de chercher ailleurs: ne lis pas `seed/data/` pour le deviner.

## Ce qu'on veut apprendre
L'écran de changement de mot de passe est-il compréhensible ? Les règles du mot de passe sont-elles annoncées avant l'échec ? Que voit-on après la connexion, et est-ce utile à un nouvel arrivant ?
Si le changement a déjà eu lieu lors d'une session précédente, l'agent le constate, se reconnecte autrement (voir AGENTS.md) et le note.
