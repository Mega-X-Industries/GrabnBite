import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../context/authContext";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import { apiRequest } from "../services/api";

interface ApplicationSummary {
  restaurantApplicationId: number;
  applicationReference: string;
  status: string;
  tradingName: string | null;
  registeredBusinessName: string | null;
  applicantName: string;
  applicantEmail: string;
  applicantEmailVerified: boolean;
  submittedAt: string | null;
  updatedAt: string;
}

const REQUIRED_DOCUMENT_LABELS: Record<string, string> = {
  CipcCertificate: "CIPC registration certificate",
  FoodPremisesCertificate: "Food premises Certificate of Acceptability",
  IdentityOrAuthority: "Identity or proof of authority",
  BankConfirmation: "Bank confirmation document",
};

function getApprovalBlocker(error: unknown): { title: string; message: string; requestText?: string } | null {
  const candidate = error as { data?: unknown; message?: string } | null;
  const data = candidate?.data as {
    message?: unknown;
    missingDocuments?: unknown;
    documentsNotApproved?: unknown;
    unapprovedDocuments?: unknown;
  } | null;
  const serverMessage = typeof data?.message === "string"
    ? data.message
    : typeof candidate?.message === "string"
      ? candidate.message.replace(/\s*\(HTTP \d+\)$/, "")
      : "";

  const missingDocuments = Array.isArray(data?.missingDocuments)
    ? data.missingDocuments.filter((item): item is string => typeof item === "string")
    : [];
  const documentsNotApproved = Array.isArray(data?.documentsNotApproved)
    ? data.documentsNotApproved.filter((item): item is string => typeof item === "string")
    : Array.isArray(data?.unapprovedDocuments)
      ? data.unapprovedDocuments.filter((item): item is string => typeof item === "string")
      : [];

  if (missingDocuments.length > 0 || documentsNotApproved.length > 0) {
    const missingLabels = missingDocuments.map((item) => REQUIRED_DOCUMENT_LABELS[item] ?? item);
    const reviewLabels = documentsNotApproved.map((item) => REQUIRED_DOCUMENT_LABELS[item] ?? item);
    const sections = [
      missingLabels.length > 0 ? `Missing documents:\\n${missingLabels.map((item) => `• ${item}`).join("\\n")}` : "",
      reviewLabels.length > 0 ? `Uploaded but not approved:\\n${reviewLabels.map((item) => `• ${item}`).join("\\n")}` : "",
    ].filter(Boolean).join("\\n\\n");
    return {
      title: "Application requirements not complete",
      message: `The restaurant cannot be approved yet.\\n\\n${sections}\\n\\nApprove an uploaded document if it is valid. If a document is missing or rejected, request a new copy from the restaurant.`,
      requestText: missingLabels.length > 0
        ? `Please upload the following missing documents so your restaurant application can be reviewed: ${missingLabels.join(", ")}.`
        : undefined,
    };
  }

  const lowerMessage = serverMessage.toLowerCase();
  if (lowerMessage.includes("payout banking details")) return { title: "Banking details still need approval", message: "The restaurant's payout banking details have not been verified yet. Review the banking details and select ‘Verify banking’ before approving the restaurant." };
  if (lowerMessage.includes("email address has not been verified")) return { title: "Applicant email not verified", message: "The applicant must verify the email address linked to their account before the restaurant can be approved." };
  if (lowerMessage.includes("only an application under review")) return { title: "Application is not ready for approval", message: "The application must be submitted for review before it can be approved. If you requested more documents, the restaurant must upload them and resubmit the application first." };
  if (lowerMessage.includes("operational restaurant profile already exists")) return { title: "Restaurant profile already exists", message: "An operational restaurant profile is already linked to this application. Refresh the application and restaurant list to confirm its current status." };
  return null;
}
interface ApplicationDetail {
  restaurantApplicationId: number;
  applicationReference: string;
  status: string;
  applicant: {
    userId: number;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    isEmailVerified: boolean;
  };
  tradingName: string | null;
  registeredBusinessName: string | null;
  cipcRegistrationNumber: string | null;
  restaurantCategory: string | null;
  physicalAddress: string | null;
  city: string | null;
  restaurantContactNumber: string | null;
  businessEmail: string | null;
  representativeFullName: string | null;
  representativePosition: string | null;
  representativeMobileNumber: string | null;
  representativeEmail: string | null;
  hasAuthorityToRepresent: boolean | null;
  offersCustomerCollection: boolean | null;
  offersRestaurantDelivery: boolean | null;
  offersGrubnBiteDelivery: boolean | null;
  averagePreparationTimeMinutes: number | null;
  maximumDeliveryDistanceKm: number | null;
  commissionOfferAccepted: boolean | null;
  submittedAt: string | null;
  documentsRequestedMessage: string | null;
  rejectionReason: string | null;
  documents: {
    restaurantDocumentId: number;
    documentType: string;
    originalFileName: string;
    contentType: string;
    fileSize: number;
    verificationStatus: string;
    adminComment: string | null;
    signedUrl: string;
  }[];
  bankingDetails: null | {
    accountHolderName: string;
    bankName: string;
    accountType: string;
    maskedAccountNumber: string;
    branchCode: string;
    payoutContactEmail: string;
    verificationStatus: string;
  };
  operatingHours: {
    dayOfWeek: string;
    isOpen: boolean;
    openingTime: string | null;
    closingTime: string | null;
  }[];
}

export default function AdminRestaurantApplicationsScreen() {
  const { user, token } = useAuth();
  const { showError } = useErrorFeedback();
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [selected, setSelected] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadApplications = useCallback(async () => {
    if (!token) return;
    try {
      const result = await apiRequest("/api/AdminRestaurantApplication", {}, token);
      setApplications(result);
      setError("");
    } catch (requestError) {
      logAppError("Admin restaurant applications operation", requestError);
      showError(getUserFacingError(requestError, { title: "We couldn't complete this action", message: "Unable to load restaurant applications.", actionLabel: "Try again" }));
    } finally {
      setLoading(false);
    }
  }, [token, showError]);

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role !== "Admin") {
      router.replace("/");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start async data loading; state updates occur after the request resolves.
    void loadApplications();
  }, [user, loadApplications]);

  async function openSignedDocument(url: string) {
    try {
      await Linking.openURL(url);
    } catch (documentError) {
      logAppError("Opening a restaurant application document", documentError);
      showError(getUserFacingError(documentError, {
        title: "We couldn't open this document",
        message: "The document could not be opened. Please try again or refresh the application.",
      }));
    }
  }

  async function openApplication(applicationId: number) {
    if (!token) return;
    try {
      setDetailLoading(true);
      setError("");
      setMessage("");
      const result = await apiRequest(
        `/api/AdminRestaurantApplication/${applicationId}`,
        {},
        token,
      );
      setSelected(result);
    } catch (requestError) {
      logAppError("Admin restaurant applications operation", requestError);
      showError(getUserFacingError(requestError, { title: "We couldn't complete this action", message: "Unable to load the application.", actionLabel: "Try again" }));
    } finally {
      setDetailLoading(false);
    }
  }

  async function performAction(path: string, body?: object, method: "PUT" | "POST" = "PUT") {
    if (!token || !selected) return;
    try {
      setWorking(true);
      setError("");
      setMessage("");
      const result = await apiRequest(
        `/api/AdminRestaurantApplication/${selected.restaurantApplicationId}${path}`,
        {
          method,
          ...(body ? { body: JSON.stringify(body) } : {}),
        },
        token,
      );
      const successMessage = result?.message || "Application updated successfully.";
      await openApplication(selected.restaurantApplicationId);
      await loadApplications();
      setMessage(successMessage);
    } catch (requestError) {
      logAppError("Admin restaurant applications operation", requestError);
      const approvalBlocker = path === "/approve" ? getApprovalBlocker(requestError) : null;
      if (approvalBlocker) {
        if (approvalBlocker.requestText) setComment(approvalBlocker.requestText);
        showError(approvalBlocker);
      } else {
        const errorDetails = requestError as { data?: { message?: unknown }; message?: string };
        const serverMessage = typeof errorDetails?.data?.message === "string"
          ? errorDetails.data.message
          : typeof errorDetails?.message === "string"
            ? errorDetails.message.replace(/\s*\(HTTP \d+\)$/, "")
            : "";
        if (path === "/approve" && serverMessage) {
          showError({ title: "Restaurant approval could not be completed", message: serverMessage });
        } else {
          showError(getUserFacingError(requestError, {
            title: "We couldn't complete this review action",
            message: "We couldn't complete the review action. Refresh the application to check its latest status, then try again.",
            actionLabel: "Refresh application",
          }), () => {
            if (selected) {
              void openApplication(selected.restaurantApplicationId);
              void loadApplications();
            }
          });
        }
      }
    } finally {
      setWorking(false);
    }
  }

  if (!user || user.role !== "Admin") return null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => selected ? setSelected(null) : router.replace("/admin-dashboard")}>
          <Text style={styles.back}>‹ {selected ? "Applications" : "Dashboard"}</Text>
        </Pressable>
        <Text style={styles.title}>Restaurant partner applications</Text>
        <Text style={styles.subtitle}>
          Review applicant information, supporting documents and payout verification before approval.
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}

      {selected ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.applicationTitle}>{selected.tradingName || selected.registeredBusinessName || selected.applicationReference}</Text>
          <Text style={styles.meta}>Reference: {selected.applicationReference} · Status: {selected.status}</Text>
          <Text style={styles.section}>Applicant</Text>
          <Text style={styles.body}>{selected.applicant.firstName} {selected.applicant.lastName}</Text>
          <Text style={styles.body}>{selected.applicant.email} · {selected.applicant.phoneNumber}</Text>
          <Text style={styles.meta}>Email verified: {selected.applicant.isEmailVerified ? "Yes" : "No"}</Text>

          <Text style={styles.section}>Business details</Text>
          <Detail label="Trading name" value={selected.tradingName} />
          <Detail label="Registered name" value={selected.registeredBusinessName} />
          <Detail label="CIPC number" value={selected.cipcRegistrationNumber} />
          <Detail label="Category" value={selected.restaurantCategory} />
          <Detail label="Address" value={[selected.physicalAddress, selected.city].filter(Boolean).join(", ")} />
          <Detail label="Business contact" value={selected.restaurantContactNumber} />
          <Detail label="Business email" value={selected.businessEmail} />
          <Detail label="Representative" value={selected.representativeFullName} />
          <Detail label="Position" value={selected.representativePosition} />
          <Detail label="Representative contact" value={selected.representativeMobileNumber} />
          <Detail label="Representative email" value={selected.representativeEmail} />
          <Detail label="Authority confirmed" value={selected.hasAuthorityToRepresent ? "Yes" : "No"} />
          <Detail label="Fulfilment" value={[
            selected.offersCustomerCollection ? "Collection" : null,
            selected.offersRestaurantDelivery ? "Restaurant delivery" : null,
            selected.offersGrubnBiteDelivery ? "GrubnBite delivery" : null,
          ].filter(Boolean).join(", ")} />
          <Detail label="Preparation time" value={selected.averagePreparationTimeMinutes ? `${selected.averagePreparationTimeMinutes} minutes` : null} />
          <Detail label="Commission accepted" value={selected.commissionOfferAccepted ? "Yes" : "No"} />

          <Text style={styles.section}>Operating hours</Text>
          {selected.operatingHours.map((hour) => (
            <Text key={hour.dayOfWeek} style={styles.body}>
              {hour.dayOfWeek}: {hour.isOpen ? `${hour.openingTime}–${hour.closingTime}` : "Closed"}
            </Text>
          ))}

          <Text style={styles.section}>Supporting documents</Text>
          {selected.documents.length === 0 ? <Text style={styles.meta}>No documents uploaded.</Text> : null}
          {selected.documents.map((document) => (
            <View key={document.restaurantDocumentId} style={styles.documentCard}>
              <Text style={styles.body}>{document.documentType} · {document.originalFileName}</Text>
              <Text style={styles.meta}>{document.verificationStatus} · {(document.fileSize / 1024).toFixed(0)} KB</Text>
              {document.adminComment ? <Text style={styles.meta}>Review note: {document.adminComment}</Text> : null}
              <View style={styles.actionRow}>
                <Action label="View file" onPress={() => { void openSignedDocument(document.signedUrl); }} disabled={working} secondary />
                <Action label="Approve document" onPress={() => performAction(`/documents/${document.restaurantDocumentId}/review`, { status: "Approved", comment })} disabled={working || document.verificationStatus === "Approved"} />
                <Action label="Reject document" onPress={() => performAction(`/documents/${document.restaurantDocumentId}/review`, { status: "Rejected", comment })} disabled={working || !comment.trim() || document.verificationStatus === "Rejected"} danger />
              </View>
            </View>
          ))}

          <Text style={styles.section}>Payout banking details</Text>
          {selected.bankingDetails ? (
            <>
              <Detail label="Account holder" value={selected.bankingDetails.accountHolderName} />
              <Detail label="Bank" value={selected.bankingDetails.bankName} />
              <Detail label="Account type" value={selected.bankingDetails.accountType} />
              <Detail label="Account number" value={selected.bankingDetails.maskedAccountNumber} />
              <Detail label="Branch code" value={selected.bankingDetails.branchCode} />
              <Detail label="Payout email" value={selected.bankingDetails.payoutContactEmail} />
              <Text style={styles.meta}>Verification: {selected.bankingDetails.verificationStatus}</Text>
              <View style={styles.actionRow}>
                <Action label="Verify banking" onPress={() => performAction("/banking/review", { isApproved: true })} disabled={working || selected.bankingDetails?.verificationStatus === "Approved"} />
                <Action label="Reject banking" onPress={() => performAction("/banking/review", { isApproved: false, comment })} disabled={working || !comment.trim()} danger />
              </View>
            </>
          ) : <Text style={styles.meta}>Banking details not supplied.</Text>}

          <Text style={styles.section}>Administrator note / request</Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Add a note or explain what must be corrected"
            placeholderTextColor="#94A3B8"
            multiline
            style={styles.comment}
          />

          <Text style={styles.section}>Review actions</Text>
          <View style={styles.actionColumn}>
            <Action label="Mark under verification" onPress={() => performAction("/under-verification", { comment })} disabled={working || selected.status !== "PendingReview"} />
            <Action label="Request more documents" onPress={() => performAction("/request-documents", { comment })} disabled={working || !comment.trim() || !["PendingReview", "UnderVerification", "DocumentsRequired"].includes(selected.status)} secondary />
            <Action label="Reject application" onPress={() => performAction("/reject", { comment })} disabled={working || !comment.trim() || ["Approved", "Rejected"].includes(selected.status)} danger />
            <Action label="Approve and activate restaurant" onPress={() => performAction("/approve", undefined, "POST")} disabled={working || !["PendingReview", "UnderVerification"].includes(selected.status)} />
          </View>
          {working ? <ActivityIndicator color="#F97316" style={{ marginTop: 16 }} /> : null}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {loading || detailLoading ? <ActivityIndicator color="#F97316" size="large" /> : null}
          <Pressable style={styles.refresh} onPress={() => { setLoading(true); void loadApplications(); }}>
            <Text style={styles.refreshText}>Refresh applications</Text>
          </Pressable>
          {!loading && applications.length === 0 ? <Text style={styles.meta}>No restaurant partner applications have been submitted yet.</Text> : null}
          {applications.map((application) => (
            <Pressable
              key={application.restaurantApplicationId}
              style={styles.applicationCard}
              onPress={() => void openApplication(application.restaurantApplicationId)}
            >
              <Text style={styles.applicationTitle}>{application.tradingName || application.registeredBusinessName || "New restaurant application"}</Text>
              <Text style={styles.body}>{application.applicantName} · {application.applicantEmail}</Text>
              <Text style={styles.meta}>Ref: {application.applicationReference} · {application.status}</Text>
              <Text style={styles.meta}>Email verified: {application.applicantEmailVerified ? "Yes" : "No"}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.body}>{value || "Not provided"}</Text>
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled,
  secondary,
  danger,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      style={[
        styles.action,
        secondary && styles.secondaryAction,
        danger && styles.dangerAction,
        disabled && styles.disabled,
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.actionText, (secondary || danger) && styles.secondaryActionText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { backgroundColor: "#071B2C", paddingHorizontal: 22, paddingTop: 52, paddingBottom: 22 },
  back: { color: "#FDBA74", fontSize: 14, fontWeight: "700", marginBottom: 14 },
  title: { color: "#FFFFFF", fontSize: 23, fontWeight: "800" },
  subtitle: { color: "#CBD5E1", fontSize: 12, lineHeight: 18, marginTop: 7 },
  content: { width: "100%", maxWidth: 900, alignSelf: "center", padding: 18, paddingBottom: 50 },
  applicationCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 15, marginTop: 12 },
  applicationTitle: { color: "#0F172A", fontSize: 17, fontWeight: "800" },
  body: { color: "#334155", fontSize: 13, lineHeight: 19, marginTop: 4 },
  meta: { color: "#64748B", fontSize: 12, marginTop: 5, lineHeight: 18 },
  section: { color: "#0F172A", fontSize: 16, fontWeight: "800", marginTop: 22, marginBottom: 8 },
  detailRow: { paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  detailLabel: { color: "#64748B", fontSize: 11, fontWeight: "700" },
  documentCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 10, padding: 12, marginTop: 9 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  actionColumn: { gap: 9 },
  action: { backgroundColor: "#F97316", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 11, alignItems: "center" },
  secondaryAction: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1" },
  dangerAction: { backgroundColor: "#FEE2E2", borderWidth: 1, borderColor: "#FECACA" },
  actionText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  secondaryActionText: { color: "#334155" },
  disabled: { opacity: 0.45 },
  comment: { minHeight: 90, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, backgroundColor: "#FFFFFF", color: "#0F172A", padding: 12, textAlignVertical: "top" },
  refresh: { backgroundColor: "#F97316", borderRadius: 9, padding: 12, alignItems: "center", marginBottom: 8 },
  refreshText: { color: "#FFFFFF", fontWeight: "800" },
  error: { color: "#B91C1C", backgroundColor: "#FEE2E2", padding: 10, marginHorizontal: 16, marginTop: 10, borderRadius: 8 },
  success: { color: "#166534", backgroundColor: "#DCFCE7", padding: 10, marginHorizontal: 16, marginTop: 10, borderRadius: 8 },
});
