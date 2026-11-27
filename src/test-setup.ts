// Polyfill IndexedDB untuk lingkungan test (jsdom tidak menyediakannya).
// Wajib dimuat sebelum modul apa pun membuat instance Dexie, karena Dexie
// menyalin dependensinya saat konstruksi.
import 'fake-indexeddb/auto';
