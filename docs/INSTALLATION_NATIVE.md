# Installation native

## Développement local
```bash
npm run mobile:start
```

Scannez le QR code avec Expo Go. Un appareil Android peut aussi lancer :
```bash
npm run mobile:android
```

Le projet natif se trouve dans `apps/mobile`.

## APK Android
Installez les dépendances puis connectez-vous à Expo :
```bash
npm install -g eas-cli
cd apps/mobile
eas login
npm run build:android-apk
```

Le profil `preview` demande à EAS de produire un APK installable sur Samsung A56.

## iPhone
iOS nécessite un compte Apple Developer pour une distribution hors App Store.
L’application peut être préparée et construite avec :
```bash
cd apps/mobile
npm run build:ios
```

Pour une installation directe en test interne, utilisez TestFlight. Pour l’App Store, utilisez une soumission EAS et compte Apple valide.

## Vérifications avant publication
- `npm run mobile:typecheck`
- `npm run mobile:test`
- `npm run mobile:android-apk`
- Vérifier les opérations sans réseau sur un appareil réel.
