# Migration vers React Native

## Architecture retenue
- Expo SDK 58 avec Expo Router.
- SQLite locale via `expo-sqlite`.
- Navigation native par onglets.
- Types et fonctions financières partagés dans l’application mobile.
- Sauvegarde JSON intégrale et rapport CSV.

## État migré
- Tableau de bord.
- Ventes avec contrôle du stock.
- Encaissement et annulation des ventes.
- Clients.
- Entrées et sorties de stock.
- Livraisons.
- Dépenses.
- Paramètres commerciaux.
- Sauvegarde, restauration et export CSV.

## Base locale
La base SQLite est nommée `huile_rouge_manager.db`. La migration version 1 crée les tables :
`settings`, `clients`, `sales`, `stock_movements`, `deliveries`, `expenses` et `audit`.

Les opérations financières qui touchent plusieurs tables sont placées dans une transaction SQLite.

## Pont des données
La PWA utilise IndexedDB et ne partage pas directement sa base avec l’application native.
Les données PWA peuvent être exportées en JSON depuis son menu Sauvegarde puis restaurées dans la version native dès que la procédure de transfert est disponible sur chaque appareil.
