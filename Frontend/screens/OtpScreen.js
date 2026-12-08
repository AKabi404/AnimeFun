import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function OtpScreen({ route, navigation }) {
  const { confirmation } = route.params || {};
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const verifyOtp = async () => {
    if (!code || code.length < 6) {
      Alert.alert("Invalid Code", "Please enter a valid 6-digit OTP.");
      return;
    }

    if (!confirmation) {
      Alert.alert("Error", "No verification session found. Please try sending OTP again.");
      navigation.goBack();
      return;
    }

    setLoading(true);
    try {
      await confirmation.confirm(code);
      Alert.alert("Success", "Phone number verified successfully!");
      // Navigation to Home will automatically be handled by App.js onAuthStateChanged listener
    } catch (error) {
      console.error("OTP Error:", error);
      Alert.alert("Verification Failed", error.message || "Invalid OTP code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>ENTER VERIFICATION CODE</Text>
        <View style={{ width: 28 }} />
      </View>

      <View style={styles.content}>
        <MaterialCommunityIcons name="shield-key-outline" size={70} color="#39FF14" style={styles.icon} />
        <Text style={styles.subtitle}>
          Enter the 6-digit code sent to your phone number.
        </Text>

        <TextInput
          style={styles.otpInput}
          placeholder="123456"
          placeholderTextColor="#333"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={setCode}
        />

        <TouchableOpacity 
          style={styles.verifyBtn} 
          onPress={verifyOtp} 
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.verifyText}>VERIFY & CONTINUE</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.resendBtn}>
          <Text style={styles.resendText}>Didn't receive code? Resend</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  header: { 
    flexDirection: "row", 
    alignItems: "center", 
    justifyContent: "space-between", 
    marginTop: 50, 
    marginBottom: 20 
  },
  headerTitle: { color: "#39FF14", fontSize: 16, fontWeight: "bold", letterSpacing: 1 },
  content: { flex: 1, justifyContent: "center", alignItems: "center", paddingBottom: 80 },
  icon: { marginBottom: 20 },
  subtitle: { color: "#888", textAlign: "center", marginBottom: 30, fontSize: 14, paddingHorizontal: 10 },
  otpInput: {
    backgroundColor: "#0a0a0a",
    color: "#39FF14",
    borderWidth: 1.5,
    borderColor: "#39FF14",
    borderRadius: 15,
    width: "80%",
    fontSize: 28,
    fontWeight: "bold",
    textAlign: "center",
    letterSpacing: 8,
    paddingVertical: 12,
    marginBottom: 30,
  },
  verifyBtn: {
    backgroundColor: "#39FF14",
    width: "80%",
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: "center",
  },
  verifyText: { color: "#000", fontWeight: "bold", fontSize: 14, letterSpacing: 1 },
  resendBtn: { marginTop: 20 },
  resendText: { color: "#666", fontSize: 12, textDecorationLine: "underline" },
});