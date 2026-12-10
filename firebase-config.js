// Die Verbindung zu deinem Firebase-Projekt (siehe ANLEITUNG.md, Schritt 4).
//
// In der Firebase-Konsole: Zahnrad oben links > Projekteinstellungen > Allgemein > ganz unten
// "Meine Apps" > die Web-App > "SDK-Einrichtung und -Konfiguration" > "Config".
// Kopiere dort den Block zwischen den geschweiften Klammern und ersetze damit `null` unten.
// Wichtig ist, dass auch "databaseURL" darin steht (die gibt es, sobald die Realtime Database
// angelegt ist).
//
// Diese Werte sind nicht geheim: Jede Firebase-Webseite liefert sie an alle Besucher aus. Was
// jemand lesen und schreiben darf, regeln die Sicherheitsregeln (Ordner firebase/).
//
// Beispiel:
// export const firebaseConfig = {
//   apiKey: 'AIza…',
//   authDomain: 'spielwerk-12345.firebaseapp.com',
//   databaseURL: 'https://spielwerk-12345-default-rtdb.europe-west1.firebasedatabase.app',
//   projectId: 'spielwerk-12345',
//   storageBucket: 'spielwerk-12345.firebasestorage.app',
//   messagingSenderId: '123456789012',
//   appId: '1:123456789012:web:abcdef123456',
// };
//
// Solange hier `null` steht, läuft Spielwerk ohne Online-Dienste: Alle Spiele gehen, die
// Spielstände bleiben im Browser, Bestenlisten, Konten und Online-Spiel sind aus.

export const firebaseConfig = {
  apiKey: 'AIzaSyAuBEIdV5z1Lb0HOuKBvCpnCYifldKktkU',
  authDomain: 'spielwerk-3daf5.firebaseapp.com',
  databaseURL: 'https://spielwerk-3daf5-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'spielwerk-3daf5',
  storageBucket: 'spielwerk-3daf5.firebasestorage.app',
  messagingSenderId: '693875203031',
  appId: '1:693875203031:web:9d2aa7026ec30169cf4992',
};
