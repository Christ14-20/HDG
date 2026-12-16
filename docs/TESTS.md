flt# Tests

Exécuter :
```bash
npm test
```

## Couverture actuelle
- prix des zones issus du classeur
- calcul du solde stock
- paiement partiel et créance
- séparation chiffre d'affaires, créance, coût des marchandises et bénéfice
- empreinte SHA-256 des sauvegardes
- détection d'une sauvegarde modifiée
- marge calculée avec le prix réel d'une vente modifiée

## Vérifications navigateur effectuées
- retour de navigation et transition d'écran
- modification d'un mouvement de stock
- modification d'une vente avec mise à jour du mouvement de stock associé
- modification d'un client, d'une dépense et d'une livraison
- affichage responsive à 320 px, 390 px et sur ordinateur sans débordement horizontal

## Validation hors ligne
Après un premier chargement HTTPS ou sur localhost :
1. Désactiver Internet dans les outils développeurs.
2. Recharger la page.
3. Ajouter une vente, un mouvement de stock et une dépense.
4. Fermer puis rouvrir l'application.
5. Vérifier que toutes les données sont présentes.
