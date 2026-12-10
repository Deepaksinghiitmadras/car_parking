# Parking Spot Mobile App (Flutter — Android & iOS)

This app connects to the live NestJS backend (`https://car-parking-xvky.onrender.com/api` by default).

## Setup (Once Flutter SDK is Installed)
```bash
cd apps/mobile
flutter create . --org in.parkingspot
flutter pub get
flutter run
```

To point to your local backend instead of Render:
```bash
flutter run --dart-define=API_URL=http://localhost:4000/api
```
