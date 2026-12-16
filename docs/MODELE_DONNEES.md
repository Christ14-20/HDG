# Modèle de données

## Tables IndexedDB
- `settings` : prix, zones, seuil de stock et informations entreprise
- `clients` : identité, téléphone, quartier et adresse
- `sales` : ventes, paiements, dettes et statut
- `deliveries` : livraison liée à une vente
- `stockMovements` : entrées, sorties et annulations
- `expenses` : dépenses selon les catégories du classeur
- `audit` : traçabilité des opérations

## Identifiants
Les entités utilisent des UUID générés localement. Les montants sont stockés en entiers GNF afin d'éviter les erreurs d'arrondi.

## Relations
- Une vente référence un client.
- Une livraison référence une vente.
- Une vente créée génère un mouvement de stock `Sortie`.
- Une annulation génère un mouvement `Entrée`.
