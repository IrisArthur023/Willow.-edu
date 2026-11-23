// Firebase configuration
import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

function clean(val, fallback = '') {
  if (!val) return fallback
  return String(val).trim().replace(/^["']|["',]+$/g, '').trim()
}

const firebaseConfig = {
  apiKey:            clean(import.meta.env.VITE_FIREBASE_API_KEY, 'AIzaSyCMg3qu79EbhEysM8nfWEaKeskF_UiQ1BY'),
  authDomain:        clean(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, 'willow-26b42.firebaseapp.com'),
  projectId:         clean(import.meta.env.VITE_FIREBASE_PROJECT_ID, 'willow-26b42'),
  storageBucket:     clean(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, 'willow-26b42.firebasestorage.app'),
  messagingSenderId: clean(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID, '1049145067665'),
  appId:             clean(import.meta.env.VITE_FIREBASE_APP_ID, '1:1049145067665:web:98337e71e610a8be669730'),
  measurementId:     clean(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID, 'G-95R2HE10K3'),
}

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp()
export const auth = getAuth(app)
export const db = getFirestore(app)
export default app
