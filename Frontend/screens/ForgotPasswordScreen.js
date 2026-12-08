import React, { useState, useRef } from "react";
import { View, TextInput, Button } from "react-native";
import { FirebaseRecaptchaVerifierModal } from "expo-firebase-recaptcha";
import { auth } from "../firebase";
import { signInWithPhoneNumber } from "firebase/auth";

export default function ForgotPasswordScreen({ navigation }) {
  const [phoneNumber, setPhoneNumber] = useState("");
  const recaptchaVerifier = useRef(null);

  const sendOtp = async () => {
    try {
      const confirmation = await signInWithPhoneNumber(
        auth,
        phoneNumber,
        recaptchaVerifier.current
      );

      navigation.navigate("Otp", { confirmation });
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
      
      <FirebaseRecaptchaVerifierModal
        ref={recaptchaVerifier}
        firebaseConfig={auth.app.options}
      />

      <TextInput
        placeholder="+91XXXXXXXXXX"
        onChangeText={setPhoneNumber}
        keyboardType="phone-pad"
        style={{ borderWidth: 1, marginBottom: 20, padding: 10 }}
      />

      <Button title="Send OTP" onPress={sendOtp} />
    </View>
  );
}
