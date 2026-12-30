"use client";

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User
} from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase/client";
import { createUserBootstrapDocuments } from "@/lib/firebase/user-documents";
import { shouldRunBootstrapForSession } from "@/lib/firebase/bootstrap-logic";
import { createWelcomeNotification } from "@/lib/notifications/notifications";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, legalConsentAccepted: boolean) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

type AuthProviderProps = {
  children: ReactNode;
};

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const bootstrappedUidRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      void (async () => {
        // Sessione persistente ripristinata dopo un ricaricamento:
        // il bootstrap (inclusa la semina servizi classici) deve
        // girare anche senza login esplicito, una volta per uid.
        if (currentUser && shouldRunBootstrapForSession(currentUser.uid, bootstrappedUidRef.current)) {
          bootstrappedUidRef.current = currentUser.uid;
          try {
            await createUserBootstrapDocuments(currentUser);
          } catch (error) {
            bootstrappedUidRef.current = null;
            console.error("Bootstrap on restored session failed", error);
          }
        }
        if (!cancelled) {
          setUser(currentUser);
          setLoading(false);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async login(email, password) {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        // Bootstrap idempotente: crea lo spazio Beauty&Souls anche per
        // account Auth preesistenti, senza sovrascrivere dati esistenti.
        await createUserBootstrapDocuments(credential.user);
        bootstrappedUidRef.current = credential.user.uid;
      },
      async register(email, password, legalConsentAccepted) {
        if (!legalConsentAccepted) {
          throw new Error("Per registrarti devi accettare privacy e termini.");
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await createUserBootstrapDocuments(credential.user, {
          legalConsentAcceptedAt: new Date().toISOString()
        });
        bootstrappedUidRef.current = credential.user.uid;
        createWelcomeNotification(credential.user.uid).catch((error) => {
          console.error("Welcome notification failed", error);
        });
      },
      async resetPassword(email) {
        await sendPasswordResetEmail(auth, email);
      },
      async logout() {
        bootstrappedUidRef.current = null;
        await signOut(auth);
      }
    }),
    [loading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth deve essere usato dentro AuthProvider.");
  }

  return context;
}
