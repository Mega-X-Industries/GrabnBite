import { router } from "expo-router";
import {useCallback, useEffect, useState, useRef} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "../services/api";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";

interface PolicyDocument {
  policyDocumentId: number;
  title: string;
  description: string;
  fileUrl: string;
  status: string;
  effectiveDate: string | null;
  version: number;
}

export default function PoliciesScreen() {
  const { showError } = useErrorFeedback();
  const [policies, setPolicies] = useState<PolicyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPoliciesRetryRef = useRef<() => void>(() => {});

  const loadPolicies = useCallback(async () => {
    try {
      const data = await apiRequest("/api/Policies");
      setPolicies(data);
      setError("");
    } catch (loadError) {
      logAppError("Loading published policy documents", loadError);
      setError("Unable to load policy documents. Please try again.");
      showError(getUserFacingError(loadError, {
        title: "We couldn't load the policies",
        message: "Published policy documents are temporarily unavailable. Please try again.",
      }), () => { loadPoliciesRetryRef.current(); });
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadPoliciesRetryRef.current = () => { void loadPolicies(); };
  }, [loadPolicies]);

  useEffect(() => {
    loadPoliciesRetryRef.current();
  }, [loadPolicies]);

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Legal and Policies</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle}>Available documents</Text>

        {loading ? (
          <View style={styles.message}>
            <ActivityIndicator size="large" color="#F97316" />
            <Text style={styles.messageText}>Loading policies…</Text>
          </View>
        ) : error ? (
          <View style={styles.message}>
            <Text style={[styles.messageText, { color: "#DC2626" }]}>{error}</Text>
            <Pressable onPress={() => { loadPoliciesRetryRef.current(); }} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : policies.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No published policies available</Text>
            <Text style={styles.emptyText}>
              Published policy documents will appear here once they have been added by GrabnBite.
            </Text>
          </View>
        ) : (
          policies.map((policy) => (
            <Pressable
              key={policy.policyDocumentId}
              accessibilityRole="button"
              onPress={() => router.push({
                pathname: "/policy-reader",
                params: { id: String(policy.policyDocumentId) },
              })}
              style={({ pressed }) => [
                styles.policyCard,
                { opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <View style={styles.policyIcon}>
                <Text style={styles.policyEmoji}>📄</Text>
              </View>
              <View style={styles.policyCopy}>
                <Text style={styles.policyTitle}>{policy.title}</Text>
                <Text style={styles.policyDescription}>{policy.description}</Text>
                <Text style={styles.policyStatus}>
                  {policy.effectiveDate
                    ? `Effective ${new Date(policy.effectiveDate).toLocaleDateString()}`
                    : "Published"}
                  {policy.version > 1 ? ` · Version ${policy.version}` : ""}
                </Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 8,
  },
  back: { color: "#F97316", fontWeight: "700", marginBottom: 6 },
  title: { color: "#071B2C", fontSize: 22, fontWeight: "800" },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    padding: 20,
    paddingTop: 12,
    paddingBottom: 50,
  },
  sectionTitle: { color: "#071B2C", fontSize: 17, fontWeight: "800", marginBottom: 12 },
  policyCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  policyIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#FFF1E6", alignItems: "center", justifyContent: "center", marginRight: 12 },
  policyEmoji: { fontSize: 20 },
  policyCopy: { flex: 1 },
  policyTitle: { color: "#071B2C", fontSize: 14, fontWeight: "800" },
  policyDescription: { color: "#64748B", fontSize: 12, lineHeight: 17, marginTop: 4 },
  policyStatus: { color: "#F97316", fontSize: 11, fontWeight: "700", marginTop: 6 },
  arrow: { color: "#F97316", fontSize: 26, marginLeft: 8 },
  message: { alignItems: "center", justifyContent: "center", padding: 28 },
  messageText: { color: "#64748B", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 10 },
  retryButton: { backgroundColor: "#F97316", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 10, marginTop: 18 },
  retryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  emptyCard: { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", borderWidth: 1, borderRadius: 12, padding: 18, alignItems: "center" },
  emptyTitle: { color: "#071B2C", fontSize: 15, fontWeight: "800", marginBottom: 6 },
  emptyText: { color: "#64748B", fontSize: 12, lineHeight: 18, textAlign: "center" },
});
