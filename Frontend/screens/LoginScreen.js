import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";

const INVALID_CREDENTIAL_MESSAGES = [
  "auth/invalid-credential",
  "auth/invalid-email",
  "auth/user-not-found",
  "auth/wrong-password",
];
import AnimeBackground from "../components/AnimeBackground";

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const login = async () => {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    if (!trimmedEmail || !trimmedPassword) {
      Alert.alert("Missing fields", "Please fill in both email and password.");
      return;
    }
    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, trimmedEmail, trimmedPassword);
      // Auth state change in App.js will switch to Main (Home tab)
    } catch (err) {
      const isInvalidCredential = INVALID_CREDENTIAL_MESSAGES.some(
        (code) => err.code === code
      );
      Alert.alert(
        "Login Failed",
        isInvalidCredential ? "Invalid user id or password." : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <AnimeBackground />

      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}
      >
        <View style={styles.card}>
          <View style={styles.logoRow}>
            <Text style={styles.logoEmoji}>⚔</Text>
            <Text style={styles.logo}>AnimeRoyale</Text>
          </View>
          <Text style={styles.subtitle}>Enter the arena</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            placeholder="you@example.com"
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            placeholder="••••••••"
            placeholderTextColor="rgba(255,255,255,0.4)"
            secureTextEntry
            style={styles.input}
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            style={styles.buttonWrap}
            onPress={login}
            activeOpacity={0.85}
            disabled={loading}
          >
            <LinearGradient
              colors={["#6366f1", "#7c3aed", "#5b21b6"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.buttonText}>Login</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate("ForgotPassword")}
            style={styles.linkTouch}
          >
            <Text style={styles.link}>Forgot Password?</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate("Signup")}
            style={styles.signupTouch}
            activeOpacity={0.8}
          >
            <Text style={styles.signup}>Create Account</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a0a12",
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "rgba(15,15,28,0.85)",
    padding: 28,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.25)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 12,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  logoEmoji: {
    fontSize: 28,
    marginRight: 8,
  },
  logo: {
    color: "#e0e7ff",
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  subtitle: {
    color: "rgba(224,231,255,0.6)",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 24,
  },
  label: {
    color: "rgba(224,231,255,0.9)",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
    marginLeft: 2,
  },
  input: {
    backgroundColor: "rgba(30,27,75,0.6)",
    color: "#fff",
    padding: 16,
    borderRadius: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.2)",
    fontSize: 16,
  },
  buttonWrap: {
    marginTop: 8,
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#6366f1",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  button: {
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 17,
    letterSpacing: 0.3,
  },
  linkTouch: {
    marginTop: 18,
    alignSelf: "center",
  },
  link: {
    color: "#a78bfa",
    fontSize: 14,
    fontWeight: "600",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(99,102,241,0.2)",
  },
  dividerText: {
    color: "rgba(224,231,255,0.5)",
    paddingHorizontal: 12,
    fontSize: 12,
    fontWeight: "600",
  },
  signupTouch: {
    backgroundColor: "rgba(99,102,241,0.15)",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(99,102,241,0.35)",
    alignItems: "center",
  },
  signup: {
    color: "#a78bfa",
    fontSize: 15,
    fontWeight: "700",
  },
});
