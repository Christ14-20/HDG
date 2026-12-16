# Architecture

## Structure
- `src/types.ts` : modèles commerciaux
- `src/db.ts` : schéma Dexie/IndexedDB
- `src/calculations.ts` : calculs financiers, stock et livraisons
- `src/backup.ts` : empreinte SHA-256 des sauvegardes
- `src/App.tsx` : écrans et opérations
- `vite.config.ts` : PWA et génération du Service Worker

## Flux
Les formulaires passent par des transactions Dexie qui mettent à jour plusieurs tables atomiquement. Chaque vente crée simultanément la vente, une sortie de stock et une entrée d'audit. Modifier une vente met à jour son mouvement de sortie associé ; les sorties liées ne sont donc pas modifiables séparément depuis le journal de stock.

Les ventes, clients, dépenses, mouvements de stock et livraisons peuvent être modifiés depuis leurs listes. Chaque modification est inscrite dans le journal d'audit.

## Hors ligne
Vite PWA pré-cache les ressources JavaScript, CSS, HTML, images et icônes. IndexedDB conserve les données après fermeture. Les sauvegardes JSON permettent le transfert entre appareils.
