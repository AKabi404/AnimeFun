import React, { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";
import { syncUserWithBackend } from "./services/api";

// AUTH SCREENS
import LoginScreen from "./screens/LoginScreen";
import SignupScreen from "./screens/SignupScreen";
import ForgotPasswordScreen from "./screens/ForgotPasswordScreen";
import OtpScreen from "./screens/OtpScreen";

// APP SCREENS
import HomeScreen from "./screens/HomeScreen";
import WatchlistScreen from "./screens/WatchlistScreen";
import FavoritesScreen from "./screens/FavoritesScreen";
import MyProfileScreen from "./screens/MyProfileScreen";
import ProfileScreen from "./screens/ProfileScreen";
import FriendsScreen from "./screens/FriendsScreen";
import FriendsListScreen from "./screens/FriendsListScreen";
import FollowersListScreen from "./screens/FollowersListScreen";
import FollowingListScreen from "./screens/FollowingListScreen";

// CHAT & MEDIA SCREENS
import GlobalChatScreen from "./screens/GlobalChatScreen";
import PrivateChatScreen from "./screens/PrivateChatScreen";
import AnimeDetailScreen from "./screens/AnimeDetailScreen";
import VideoPlayerScreen from "./screens/VideoPlayerScreen";
import WatchPartyScreen from "./screens/WatchPartyScreen";

const Stack = createNativeStackNavigator();

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // UPDATED EFFECT WITH BACKEND SYNC
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        await syncUserWithBackend(u); // Syncs Firebase user to MongoDB
      }
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  if (loading) return null;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <>
            
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="AnimeDetail" component={AnimeDetailScreen} />
            <Stack.Screen name="VideoPlayer" component={VideoPlayerScreen} /> 
            <Stack.Screen name="WatchParty" component={WatchPartyScreen} />
            <Stack.Screen name="WatchlistScreen" component={WatchlistScreen} />
            <Stack.Screen name="FavoritesScreen" component={FavoritesScreen} />
            
            
            <Stack.Screen name="MyProfileScreen" component={MyProfileScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            
            
            <Stack.Screen name="FriendsScreen" component={FriendsScreen} />
            <Stack.Screen name="FriendsList" component={FriendsListScreen} />
            <Stack.Screen name="FollowersListScreen" component={FollowersListScreen} />
            <Stack.Screen name="FollowingListScreen" component={FollowingListScreen} />
            
          
            <Stack.Screen name="GlobalChat" component={GlobalChatScreen} />
            <Stack.Screen name="PrivateChat" component={PrivateChatScreen} />
          </>
        ) : (
          <>
            {/* Authentication Flow */}
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="Otp" component={OtpScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}