// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getAnalytics, isSupported } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCMg3qu79EbhEysM8nfWEaKeskF_UiQ1BY",
  authDomain: "willow-26b42.firebaseapp.com",
  projectId: "willow-26b42",
  storageBucket: "willow-26b42.firebasestorage.app",
  messagingSenderId: "1049145067665",
  appId: "1:1049145067665:web:98337e71e610a8be669730",
  measurementId: "G-95R2HE10K3",
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);

let analytics = null;
if (typeof window !== "undefined") {
  isSupported().then((yes) => {
    if (yes) analytics = getAnalytics(app);
  }).catch(() => {});
}

export { analytics };
export default app;
