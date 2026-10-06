// Firebase configuration
// Set your credentials in .env.local (copy from .env.example)
// https://console.firebase.google.com → Project Settings → General → Your apps
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

function clean(val, fallback = '') {
  if (!val) return fallback
  return String(val).trim().replace(/^["']|["',]+$/g, '').trim()
}

const firebaseConfig = {
  apiKey:            clean(import.meta.env.VITE_FIREBASE_API_KEY, "AIzaSyCgDDwcx2KrqOG9gsuR4rebLjaxCd4vgd4"),
  authDomain:        clean(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, "gen-lang-client-0861129277.firebaseapp.com"),
  projectId:         clean(import.meta.env.VITE_FIREBASE_PROJECT_ID, "gen-lang-client-0861129277"),
  storageBucket:     clean(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, "gen-lang-client-0861129277.firebasestorage.app"),
  messagingSenderId: clean(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID, "597603414029"),
  appId:             clean(import.meta.env.VITE_FIREBASE_APP_ID, "1:597603414029:web:8a009f3e3ad3bc3043a544"),
  measurementId:     clean(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID, "G-9NYKR6NYSN"),
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
