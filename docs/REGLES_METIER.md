# Règles métier issues du classeur

## Valeurs initiales
- Prix bidon 20 L au dépôt : 300 000 GNF.
- Coût rendu Conakry : 180 000 GNF.
- Livraison Zone 1 : 25 000 GNF.
- Livraison Zone 2 : 50 000 GNF.
- Livraison Zone 3 : 75 000 GNF.
- Retrait dépôt : livraison facturée à 0 GNF.

La feuille paramètres indique explicitement que les tarifs de livraison sont des exemples à remplacer après confirmation.

## Calculs
- Prix des bidons = quantité × prix de vente.
- Livraison = tarif automatique selon la zone.
- Total vente = prix des bidons + livraison.
- Créance = total − montant encaissé.
- Solde stock = entrées − sorties.
- Marge brute estimée = quantité vendue × (prix de vente − coût rendu).
- Bénéfice net estimé = marge brute − dépenses enregistrées.

## Paiement
Les valeurs du classeur sont `Oui`, `Partiel`, `Non`. Un paiement partiel conserve une créance.

## Livraisons
Gain/perte = montant payé par le client − coût réel.

## Stock
La feuille impose une règle FIFO. L'application conserve l'historique des mouvements et refuse une sortie supérieure au stock disponible.

## Dépenses
Achat huile, Transport approvisionnement, Bidon vide, Stockage, Livraison clients, Manutention, Communication et Divers.
