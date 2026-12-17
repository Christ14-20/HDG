# Huile Rouge Manager

Application mobile installable hors ligne pour la gestion commerciale de l'huile rouge.

## Technologies
- React + TypeScript
- Vite
- Tailwind CSS
- IndexedDB avec Dexie
- PWA via `vite-plugin-pwa`
- Lucide React
- XLSX

## Démarrage
```bash
npm install
npm run dev
```

Build de production :
```bash
npm run build
npm run preview
```

Tests :
```bash
npm test
```

## Application native Expo
Le projet React Native se trouve dans `apps/mobile`.

```bash
npm run mobile:typecheck
npm run mobile:test
npm run mobile:start
npm run mobile:android-apk
npm run mobile:ios
```

Documentation native :
- [Migration native](docs/MIGRATION_NATIVE.md)
- [Installation Android et iOS](docs/INSTALLATION_NATIVE.md)

## Hors ligne
Les données sont enregistrées dans IndexedDB sur chaque appareil. Le Service Worker met en cache l'application après le premier chargement HTTPS ou sur `localhost`. Une sauvegarde JSON vérifiée est disponible dans **Menu > Sauvegarde**.

Les ventes, clients, livraisons, dépenses et mouvements de stock disposent d'une action de modification dans leurs listes. La navigation comprend un bouton **Retour** et des transitions adaptées au réglage « réduire les animations » du téléphone.

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Modèle de données](docs/MODELE_DONNEES.md)
- [Règles métier](docs/REGLES_METIER.md)
- [Tests](docs/TESTS.md)
- [Installation PWA](docs/INSTALLATION.md)
