import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import {
  ActivityIndicator,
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
import {
  createDriverApplication,
  deleteDriverApplicationDocument,
  DriverApplication,
  DriverDocumentType,
  getMyDriverApplication,
  getPublishedPolicyDocuments,
  PublishedPolicyDocument,
  saveDriverApplicationDraft,
  submitDriverApplication,
  uploadDriverApplicationDocument,
} from "../services/driverApplicationService";

const NAVY = "#071B2C";
const ORANGE = "#F97316";
const MUTED = "#64748B";

const fieldGroups = [
  {
    title: "1. Personal information",
    fields: [
      ["fullLegalName", "Full legal name"], ["surname", "Surname"],
      ["preferredName", "Preferred name"], ["idOrPassportNumber", "South African ID / passport number"],
      ["dateOfBirth", "Date of birth (YYYY-MM-DD)"], ["nationality", "Nationality"],
      ["mobileNumber", "Mobile number"], ["alternativeContactNumber", "Alternative contact number"],
      ["emailAddress", "Email address"], ["residentialAddress", "Residential address"],
      ["suburbOrTownship", "Suburb / township"], ["cityOrTown", "City / town"],
      ["province", "Province"], ["postalCode", "Postal code"],
    ],
  },
  {
    title: "2. Partner and business information",
    fields: [
      ["registeredBusinessName", "Registered business name (if applicable)"],
      ["companyRegistrationNumber", "Company registration number"],
      ["businessAddress", "Business address"], ["businessRepresentative", "Business representative"],
      ["numberOfDrivers", "Number of drivers (fleet / company applicants)"],
    ],
  },
  {
    title: "3. Vehicle information",
    fields: [
      ["vehicleMake", "Vehicle make"], ["vehicleModel", "Vehicle model"],
      ["vehicleYear", "Vehicle year"], ["vehicleRegistration", "Registration number (if applicable)"],
      ["vehicleColour", "Vehicle colour"], ["vehicleType", "Vehicle type"],
      ["vehicleOwner", "Vehicle owner"],
    ],
  },
  {
    title: "4. Delivery equipment",
    fields: [["otherEquipment", "Other equipment"]],
  },
  {
    title: "5. Availability and service area",
    fields: [
      ["preferredProvince", "Preferred province"], ["preferredCityOrTown", "City / town"],
      ["preferredAreas", "Suburbs / areas"], ["workingDays", "Working days (e.g. Mon, Tue, Sat)"],
      ["availability", "Availability (Morning, Afternoon, Evening or Flexible)"],
      ["outsidePreferredArea", "Accept deliveries outside preferred area? (Yes / No / Subject to agreement)"],
    ],
  },
  {
    title: "6. Banking and payment details",
    fields: [
      ["accountHolderName", "Account holder's full name"], ["bankName", "Bank"],
      ["bankAccountNumber", "Account number"], ["accountType", "Account type"],
      ["branchCode", "Branch code"],
      ["accountHolderIdOrRegistrationNumber", "Account holder ID / registration number"],
    ],
  },
  {
    title: "7. Emergency contact",
    fields: [
      ["emergencyContactName", "Emergency contact full name"],
      ["emergencyContactRelationship", "Relationship"],
      ["emergencyContactNumber", "Contact number"],
      ["emergencyContactAlternativeNumber", "Alternative contact number"],
    ],
  },
  {
    title: "8. Experience and background",
    fields: [
      ["previousCompanyOrPlatform", "Previous company / platform"],
      ["experienceDuration", "Duration of experience"],
      ["previousDeliveryTypes", "Type of deliveries handled"],
      ["trainingDetails", "Training / certificate details"],
    ],
  },
  {
    title: "9. Electronic signature",
    fields: [
      ["signatureFullLegalName", "Applicant's full legal name"],
      ["signatureIdOrPassportNumber", "ID / passport number"],
      ["signatureEmailAddress", "Email address"],
      ["signatureMobileNumber", "Mobile number"],
    ],
  },
] as const;

const optionGroups = [
  { key: "partnerType", label: "Delivery partner type", values: ["Bicycle courier", "Motorcycle courier", "Scooter courier", "Private motor vehicle courier", "Other"] },
  { key: "applyingAs", label: "Applying as", values: ["Individual", "Registered delivery business", "Fleet owner", "Company representative"] },
  { key: "commercialDeliveryInsurance", label: "Does insurance cover commercial delivery use?", values: ["Yes", "No", "To be confirmed"] },
] as const;

const toggleGroups = [
  {
    title: "Vehicle compliance",
    fields: [
      ["isRoadworthy", "Vehicle is roadworthy"], ["isLicensed", "Vehicle is licensed"],
      ["isInsured", "Vehicle is insured"],
      ["requiresProfessionalDrivingPermit", "A professional driving permit is legally required"],
      ["requiresRoadworthiness", "Roadworthiness documentation is legally required"],
      ["vehicleOwnedByApplicant", "Vehicle is owned by the applicant"],
    ],
  },
  {
    title: "Delivery equipment",
    fields: [
      ["hasInsulatedDeliveryBag", "Insulated food delivery bag"],
      ["hasSecureTransportContainer", "Secure food transport container"],
      ["hasSmartphone", "Smartphone"], ["hasMobileInternet", "Mobile internet access"],
      ["hasPhoneHolder", "Phone holder"], ["hasProtectiveClothing", "Protective clothing"],
      ["hasHelmet", "Helmet (where applicable)"], ["hasReflectiveEquipment", "Reflective / visibility equipment"],
      ["needsEquipmentAssistance", "Need assistance obtaining delivery equipment?"],
    ],
  },
  {
    title: "Experience",
    fields: [
      ["hasDeliveryExperience", "Previously worked as a delivery driver or courier?"],
      ["hasFoodDeliveryExperience", "Food delivery experience?"],
      ["hasRelevantTraining", "Relevant training / certificates?"],
    ],
  },
  {
    title: "Required policy acknowledgements",
    fields: [
      ["acknowledgedDeliveryPartnerAgreement", "Delivery Partner Agreement"],
      ["acknowledgedCollectionProcedures", "Delivery and Collection Procedures"],
      ["acknowledgedCodeOfConduct", "Delivery Partner Code of Conduct"],
      ["acknowledgedFailedDeliveryPolicy", "Failed and Delayed Delivery Policy"],
      ["acknowledgedAccidentAndLiabilityPolicy", "Accident, Damage and Liability Policy"],
      ["acknowledgedPaymentSchedule", "Delivery Partner Payment Schedule"],
    ],
  },
  {
    title: "Declarations and consent",
    fields: [
      ["confirmedInformationAccurate", "The information provided is accurate and complete."],
      ["confirmedDocumentAuthority", "Documents belong to me or are submitted with proper authority."],
      ["consentedToVerification", "I consent to identity, licence, vehicle and information verification."],
      ["confirmedLegalCompliance", "I will maintain the licences, permits, vehicle documents and insurance required."],
      ["acknowledgedNoGuaranteedAcceptance", "I understand that submitting this application does not guarantee acceptance."],
      ["acceptedPlatformPolicies", "I agree to comply with GrubnBite policies once accepted and activated."],
      ["acknowledgedCompensationSeparation", "I understand courier compensation is separate from the customer delivery service fee."],
      ["acknowledgedWorkingRelationship", "I understand the legal nature of the working relationship is determined by applicable law and facts."],
      ["consentedToPersonalInformationProcessing", "I consent to processing my information for onboarding, verification, payment, safety and legal compliance."],
      ["acknowledgedPopia", "I understand my personal information will be handled in accordance with POPIA."],
    ],
  },
] as const;

const documentTypes: { type: DriverDocumentType; label: string; note: string }[] = [
  { type: "IdentityDocument", label: "Certified ID or passport", note: "Required" },
  { type: "ProofOfAddress", label: "Proof of residential address", note: "Required" },
  { type: "ProfilePhotograph", label: "Recent profile photograph", note: "Required" },
  { type: "DriversLicence", label: "Valid driver's licence", note: "Where required for your vehicle" },
  { type: "ProfessionalDrivingPermit", label: "Professional driving permit", note: "Where legally required" },
  { type: "BusinessRegistration", label: "Business registration documents", note: "For business / fleet applicants" },
  { type: "VehicleRegistrationCertificate", label: "Vehicle registration certificate", note: "For motor vehicles" },
  { type: "VehicleLicence", label: "Valid vehicle licence documentation", note: "For motor vehicles" },
  { type: "RoadworthinessCertificate", label: "Roadworthiness documentation", note: "Where required" },
  { type: "ProofOfInsurance", label: "Proof of insurance", note: "For motor vehicles" },
  { type: "ThirdPartyVehiclePermission", label: "Owner's written permission to use bicycle / vehicle", note: "Required if it is not owned by you" },
  { type: "BankConfirmation", label: "Bank confirmation letter / statement", note: "Required" },
];

const requiredFieldKeys = new Set([
  "fullLegalName", "surname", "idOrPassportNumber", "dateOfBirth", "nationality",
  "mobileNumber", "emailAddress", "residentialAddress", "cityOrTown", "province",
  "applyingAs", "vehicleType", "vehicleOwner", "accountHolderName", "bankName",
  "bankAccountNumber", "accountType", "branchCode", "emergencyContactName",
  "emergencyContactNumber", "signatureFullLegalName", "signatureIdOrPassportNumber",
  "signatureEmailAddress", "signatureMobileNumber",
]);

const requiredToggleKeys = new Set([
  "acknowledgedDeliveryPartnerAgreement", "acknowledgedCollectionProcedures",
  "acknowledgedCodeOfConduct", "acknowledgedFailedDeliveryPolicy",
  "acknowledgedAccidentAndLiabilityPolicy", "acknowledgedPaymentSchedule",
  "confirmedInformationAccurate", "confirmedDocumentAuthority", "consentedToVerification",
  "confirmedLegalCompliance", "acknowledgedNoGuaranteedAcceptance", "acceptedPlatformPolicies",
  "acknowledgedCompensationSeparation", "acknowledgedWorkingRelationship",
  "consentedToPersonalInformationProcessing", "acknowledgedPopia",
]);

const applicationSteps = [
  "Personal information",
  "Partner and business information",
  "Residential address and service area",
  "Vehicle details and compliance",
  "Delivery equipment and experience",
  "Banking and emergency contact",
  "Supporting documents",
  "Policies, declarations and signature",
];

const initialForm: Record<string, any> = {
  acknowledgedDeliveryPartnerAgreement: false,
  acknowledgedCollectionProcedures: false,
  acknowledgedCodeOfConduct: false,
  acknowledgedFailedDeliveryPolicy: false,
  acknowledgedAccidentAndLiabilityPolicy: false,
  acknowledgedPaymentSchedule: false,
  confirmedInformationAccurate: false,
  confirmedDocumentAuthority: false,
  consentedToVerification: false,
  confirmedLegalCompliance: false,
  acknowledgedNoGuaranteedAcceptance: false,
  acceptedPlatformPolicies: false,
  acknowledgedCompensationSeparation: false,
  acknowledgedWorkingRelationship: false,
  consentedToPersonalInformationProcessing: false,
  acknowledgedPopia: false,
  hasInsulatedDeliveryBag: false,
  hasSecureTransportContainer: false,
  hasSmartphone: false,
  hasMobileInternet: false,
  hasPhoneHolder: false,
  hasProtectiveClothing: false,
  hasHelmet: false,
  hasReflectiveEquipment: false,
  requiresDriversLicence: true,
  requiresProfessionalDrivingPermit: false,
  requiresRoadworthiness: false,
  bankAccountNumber: "",
  signatureMethod: "EmailVerification",
};

export default function DriverApplicationScreen() {
  const { user, token, loading: authLoading } = useAuth();
  const { showError } = useErrorFeedback();
  const [application, setApplication] = useState<DriverApplication | null>(null);
  const [form, setForm] = useState<Record<string, any>>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [policies, setPolicies] = useState<PublishedPolicyDocument[]>([]);
  const [acknowledgedPolicyIds, setAcknowledgedPolicyIds] = useState<number[]>([]);
  const [viewedPolicyIds, setViewedPolicyIds] = useState<number[]>([]);
  const [policiesError, setPoliciesError] = useState("");
  const isBicyclePartner = form.partnerType === "Bicycle courier";
  const isMotorVehiclePartner = ["Motorcycle courier", "Scooter courier", "Private motor vehicle courier", "Other"].includes(String(form.partnerType ?? ""));
  const isBusinessApplicant = ["Registered delivery business", "Fleet owner", "Company representative"].includes(String(form.applyingAs ?? ""));
  const isFieldRequired = (key: string) => {
    if (key === "bankAccountNumber" && application?.maskedAccountNumber) return false;
    if (isMotorVehiclePartner && ["vehicleMake", "vehicleModel", "vehicleYear", "vehicleRegistration", "vehicleColour"].includes(key)) return true;
    return requiredFieldKeys.has(key);
  };
  const isToggleRequired = (key: string) =>
    requiredToggleKeys.has(key) ||
    (isBicyclePartner && ["hasHelmet", "hasReflectiveEquipment"].includes(key));
  const isDocumentRequired = (type: DriverDocumentType) => {
    if (["IdentityDocument", "ProofOfAddress", "ProfilePhotograph", "BankConfirmation"].includes(type)) return true;
    if (type === "BusinessRegistration") return isBusinessApplicant;
    if (type === "ThirdPartyVehiclePermission") return form.vehicleOwnedByApplicant === false;
    if (isMotorVehiclePartner && ["DriversLicence", "VehicleRegistrationCertificate", "VehicleLicence", "ProofOfInsurance"].includes(type)) return true;
    if (type === "ProfessionalDrivingPermit") return isMotorVehiclePartner && Boolean(form.requiresProfessionalDrivingPermit);
    if (type === "RoadworthinessCertificate") return isMotorVehiclePartner && Boolean(form.requiresRoadworthiness);
    return false;
  };
  const visibleDocumentTypes = documentTypes.filter((item) => {
    if (item.type === "DriversLicence") return isMotorVehiclePartner;
    if (item.type === "ProfessionalDrivingPermit") return isMotorVehiclePartner && Boolean(form.requiresProfessionalDrivingPermit);
    if (item.type === "BusinessRegistration") return isBusinessApplicant;
    if (["VehicleRegistrationCertificate", "VehicleLicence", "ProofOfInsurance"].includes(item.type)) return isMotorVehiclePartner;
    if (item.type === "RoadworthinessCertificate") return isMotorVehiclePartner && Boolean(form.requiresRoadworthiness);
    if (item.type === "ThirdPartyVehiclePermission") return form.vehicleOwnedByApplicant === false;
    return true;
  });

  const renderFields = (
    fields: readonly (readonly [string, string])[],
    labelOverrides: Record<string, string> = {},
  ) => fields.map(([key, label]) => (
    <View key={key} style={styles.field}>
      <Text style={styles.label}>
        {labelOverrides[key] ?? label}
        {isFieldRequired(key) ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
      <TextInput
        style={styles.input}
        value={String(form[key] ?? "")}
        onChangeText={(value) => update(key, value)}
        placeholder={labelOverrides[key] ?? label}
        placeholderTextColor="#94A3B8"
        autoCapitalize={key.toLowerCase().includes("email") ? "none" : "sentences"}
        keyboardType={key.toLowerCase().includes("number") || key === "vehicleYear" || key === "postalCode" || key === "branchCode" ? "numeric" : "default"}
        secureTextEntry={key === "bankAccountNumber"}
      />
    </View>
  ));

  const renderOptionGroup = (group: (typeof optionGroups)[number] | undefined) => group ? (
    <View key={group.key} style={styles.group}>
      <Text style={styles.label}>
        {group.label}
        {["partnerType", "applyingAs"].includes(group.key) ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
      <View style={styles.chips}>
        {group.values.map((value) => (
          <Pressable key={value} onPress={() => update(group.key, value)} style={[styles.chip, form[group.key] === value && styles.chipSelected]}>
            <Text style={[styles.chipText, form[group.key] === value && styles.chipTextSelected]}>{value}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;

  const renderToggleGroup = (group: (typeof toggleGroups)[number]) => (
    <View key={group.title} style={styles.group}>
      <Text style={styles.subsection}>{group.title}</Text>
      {group.fields.map(([key, label]) => (
        <Pressable key={key} style={styles.toggleRow} onPress={() => update(key, !Boolean(form[key]))}>
          <View style={[styles.checkbox, form[key] && styles.checkboxSelected]}>{form[key] ? <Text style={styles.checkmark}>✓</Text> : null}</View>
          <Text style={styles.toggleLabel}>
            {label}
            {isToggleRequired(key) ? <Text style={styles.requiredMark}> *</Text> : null}
          </Text>
        </Pressable>
      ))}
    </View>
  );


  const loadApplication = useCallback(async () => {
    if (!token) return;
    try {
      await createDriverApplication(token);
      const result = await getMyDriverApplication(token);
      setApplication(result);
      setForm({ ...initialForm, ...result, bankAccountNumber: "", signatureMethod: "EmailVerification" });

      try {
        const publishedPolicies = await getPublishedPolicyDocuments();
        setPolicies(publishedPolicies);
        setPoliciesError("");

        let savedAcknowledgements: { policyDocumentId: number; version: number }[] = [];
        try {
          savedAcknowledgements = result.policyVersionsOrLinks
            ? JSON.parse(result.policyVersionsOrLinks)
            : [];
        } catch {
          savedAcknowledgements = [];
        }

        const currentAcknowledgements = publishedPolicies
          .filter((policy) => savedAcknowledgements.some(
            (saved) => saved.policyDocumentId === policy.policyDocumentId && saved.version === policy.version,
          ))
          .map((policy) => policy.policyDocumentId);
        setAcknowledgedPolicyIds(currentAcknowledgements);
        setViewedPolicyIds(currentAcknowledgements);
      } catch (policyError: any) {
        setPolicies([]);
        setAcknowledgedPolicyIds([]);
        setViewedPolicyIds([]);
        setPoliciesError("Current policy documents could not be loaded. Please refresh and try again.");
        logAppError("Loading published driver policies", policyError);
        showError(getUserFacingError(policyError, {
          title: "We couldn't load the current policies",
          message: "The documents you need to review are temporarily unavailable. Please try again.",
        }));
      }
      setError("");
    } catch (requestError: any) {
      logAppError("Loading the driver application", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't load your application",
        message: "Your driver application details are temporarily unavailable. Please try again.",
      }));
    } finally {
      setLoading(false);
    }
  }, [token, showError]);

  useEffect(() => {
    if (authLoading) return;
    if (!token || user?.role !== "Driver") {
      router.replace("/login");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start async data loading; state updates occur after the request resolves.
    void loadApplication();
  }, [authLoading, token, user?.role, loadApplication]);

  const update = (key: string, value: any) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const buildPayload = () => {
    const {
      driverApplicationId, applicationReference, status, documents,
      maskedAccountNumber, createdAt, updatedAt, submittedAt,
      reviewedByUserId, reviewedAt, adminComments, rejectionReason,
      documentsRequestedMessage, ...payload
    } = form;
    return {
      ...payload,
      dateOfBirth: payload.dateOfBirth || null,
      vehicleYear: payload.vehicleYear ? Number(payload.vehicleYear) : null,
      numberOfDrivers: payload.numberOfDrivers ? Number(payload.numberOfDrivers) : null,
      signatureMethod: "EmailVerification",
      policyVersionsOrLinks: JSON.stringify(
        policies
          .filter((policy) => acknowledgedPolicyIds.includes(policy.policyDocumentId))
          .map((policy) => ({
            policyDocumentId: policy.policyDocumentId,
            title: policy.title,
            version: policy.version,
          })),
      ),
    };
  };

  const saveDraft = async (showAlert = true) => {
    if (!token) return false;

    const numberOfDriversValue = String(form.numberOfDrivers ?? "").trim();
    if (numberOfDriversValue) {
      const numberOfDrivers = Number(numberOfDriversValue);
      if (!Number.isSafeInteger(numberOfDrivers) || numberOfDrivers < 1 || numberOfDrivers > 1000) {
        setError("Number of drivers must be a whole number between 1 and 1,000.");
        return false;
      }
    }

    const vehicleYearValue = String(form.vehicleYear ?? "").trim();
    if (vehicleYearValue) {
      const vehicleYear = Number(vehicleYearValue);
      const latestAllowedYear = new Date().getFullYear() + 1;
      if (!Number.isInteger(vehicleYear) || vehicleYear < 1900 || vehicleYear > latestAllowedYear) {
        setError(`Vehicle year must be between 1900 and ${latestAllowedYear}.`);
        return false;
      }
    }

    try {
      setSaving(true);
      setError("");
      await saveDriverApplicationDraft(buildPayload(), token);
      await loadApplication();
      if (showAlert) setNotice("Your driver partner application draft has been saved.");
      return true;
    } catch (requestError: any) {
      logAppError("Saving the driver application draft", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't save your application",
        message: "Your application changes have not been saved. Please try again.",
      }));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = async () => {
    if (saving || submitting) return;
    const saved = await saveDraft(false);
    if (saved) {
      setCurrentStep((step) => Math.min(7, step + 1));
      setError("");
    }
  };

  const handlePrevious = () => {
    setError("");
    setCurrentStep((step) => Math.max(0, step - 1));
  };

  const uploadDocument = async (documentType: DriverDocumentType) => {
    if (!token) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: documentType === "ProfilePhotograph"
          ? ["image/jpeg", "image/png", "image/webp"]
          : ["application/pdf", "image/jpeg", "image/png", "image/webp"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      setUploadingType(documentType);
      setError("");
      await uploadDriverApplicationDocument(
        documentType,
        { uri: asset.uri, name: asset.name, mimeType: asset.mimeType || "application/pdf" },
        token,
      );
      await loadApplication();
      setNotice("Document uploaded successfully.");
    } catch (requestError: any) {
      logAppError("Uploading a driver application document", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't upload this document",
        message: "The document has not been uploaded. Check the file and your connection, then try again.",
      }));
    } finally {
      setUploadingType(null);
    }
  };

  const removeDocument = async (documentId: number) => {
    if (!token) return;
    try {
      await deleteDriverApplicationDocument(documentId, token);
      await loadApplication();
    } catch (requestError: any) {
      logAppError("Removing a driver application document", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't remove this document",
        message: "The document has not been removed. Please try again.",
      }));
    }
  };

  const handleSubmit = async () => {
    if (!token) return;
    if (policiesError) {
      setError("Current policy documents could not be loaded. Refresh the application before submitting.");
      return;
    }
    const unacknowledgedPolicies = policies.filter(
      (policy) => !acknowledgedPolicyIds.includes(policy.policyDocumentId),
    );
    if (unacknowledgedPolicies.length > 0) {
      setError("Read and acknowledge every current policy document before submitting: " +
        unacknowledgedPolicies.map((policy) => policy.title).join(", "));
      return;
    }
    const saved = await saveDraft(false);
    if (!saved) return;
    try {
      setSubmitting(true);
      setError("");
      const result = await submitDriverApplication(token);
      setNotice(result?.message || "Your application has been submitted for review.");
      await loadApplication();
    } catch (requestError: any) {
      const missing = requestError?.data?.missingItems;
      if (Array.isArray(missing) && missing.length) {
        const personalStepItems = [
          "Full legal name", "Surname", "South African ID or passport number",
          "Date of birth", "Nationality", "Mobile number", "Email address",
        ];
        const addressStepItems = ["Residential address", "City or town", "Province"];
        const vehicleStepItems = [
          "Delivery partner type", "Vehicle type", "Vehicle owner",
          "Vehicle ownership confirmation", "Vehicle make", "Vehicle model",
          "Vehicle year", "Vehicle registration number", "Vehicle colour",
        ];
        const equipmentStepItems = ["Helmet for bicycle courier", "Reflective safety equipment for bicycle courier"];
        const bankingStepItems = [
          "Bank account holder", "Bank name", "Bank account number", "Bank account type",
          "Branch code", "Emergency contact", "Emergency contact number",
        ];
        const documentStepItems = [
          "Certified ID or passport", "Proof of residential address", "Recent profile photograph",
          "Bank confirmation letter or statement", "Vehicle registration certificate",
          "Valid vehicle licence documentation", "Proof of vehicle insurance",
          "Valid driver's licence", "Professional driving permit", "Roadworthiness documentation",
          "Permission to use the bicycle or vehicle", "Business registration documents",
        ];
        const firstMissingItem = String(missing[0]);
        const stepForMissingItem = (item: string) => {
          if (personalStepItems.includes(item)) return 0;
          if (item === "Applying as") return 1;
          if (addressStepItems.includes(item)) return 2;
          if (vehicleStepItems.includes(item)) return 3;
          if (equipmentStepItems.includes(item)) return 4;
          if (bankingStepItems.includes(item)) return 5;
          if (documentStepItems.includes(item)) return 6;
          return 7;
        };
        setCurrentStep(stepForMissingItem(firstMissingItem));
        setShowSubmitConfirmation(false);
        setError("Please complete the following items before submitting:\\n• " + missing.join("\\n• "));
      } else {
        logAppError("Submitting the driver application", requestError);
        showError(getUserFacingError(requestError, {
          title: "We couldn't confirm your submission",
          message: "Your application may already have been submitted. Refresh its status before trying to submit again.",
          actionLabel: "Refresh application",
        }), () => { void loadApplication(); });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={ORANGE} /><Text style={styles.muted}>Loading your application...</Text></View>;
  }

  if (!token || user?.role !== "Driver" || !application) {
    return <View style={styles.center}><Text style={styles.error}>{error || "Your driver application could not be found."}</Text></View>;
  }

  const editable = application.status === "Draft" || application.status === "DocumentsRequired";

  if (!editable) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.pageHeader}>
            <View style={styles.headerTopRow}>
              <Pressable onPress={() => router.replace("/driver-dashboard")}>
                <Text style={styles.backText}>‹  Driver dashboard</Text>
              </Pressable>
            </View>
            <Text style={styles.title}>Delivery partner application</Text>
            <Text style={styles.status}>Status: {application.status.replace(/([a-z])([A-Z])/g, "$1 $2")}</Text>
            <Text style={styles.reference}>Reference: {application.applicationReference}</Text>
          </View>
          <Text style={styles.body}>
            {application.status === "PendingReview" ? "Your application and supporting documents have been submitted. An administrator will review them. You cannot accept deliveries until approval." :
             application.status === "UnderVerification" ? "Your application is being verified. You cannot accept deliveries until approval." :
             application.status === "Approved" ? "Your application has been approved. You can now use the driver dashboard." :
             "Your application was rejected. Review the administrator feedback below."}
          </Text>
          {application.documentsRequestedMessage ? <Text style={styles.notice}>Additional documents requested: {application.documentsRequestedMessage}</Text> : null}
          {application.rejectionReason ? <Text style={styles.error}>{application.rejectionReason}</Text> : null}
          <Text style={styles.section}>Uploaded documents</Text>
          {(application.documents || []).map((document) => (
            <View key={document.driverApplicationDocumentId} style={styles.documentRow}>
              <Text style={styles.documentName}>{document.documentType}: {document.originalFileName}</Text>
              <Text style={styles.muted}>{document.verificationStatus}</Text>
            </View>
          ))}
          <Pressable style={styles.secondaryButton} onPress={loadApplication}><Text style={styles.secondaryText}>Refresh application status</Text></Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.pageHeader}>
          <View style={styles.headerTopRow}>
            <Pressable onPress={() => router.replace("/driver-dashboard")}>
              <Text style={styles.backText}>‹  Driver dashboard</Text>
            </Pressable>
          </View>
          <Text style={styles.title}>Delivery partner application</Text>
          <Text style={styles.status}>Status: {application.status.replace(/([a-z])([A-Z])/g, "$1 $2")}</Text>
          <Text style={styles.reference}>Reference: {application.applicationReference}</Text>
          <Text style={styles.stepProgress}>Step {currentStep + 1} of 8 · {applicationSteps[currentStep]}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${((currentStep + 1) / 8) * 100}%` }]} />
          </View>
          <Text style={styles.helper}>Complete one section at a time. Your progress is saved when you continue, and you can return to previous sections.</Text>
          <Text style={styles.requiredLegend}><Text style={styles.requiredMark}>*</Text> Required before submission. Fields without an asterisk are optional.</Text>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {application.documentsRequestedMessage ? <Text style={styles.notice}>Additional information requested by GrubnBite: {application.documentsRequestedMessage}</Text> : null}
        {application.rejectionReason ? <Text style={styles.error}>{application.rejectionReason}</Text> : null}

        {currentStep === 0 ? (
          <View>
            <Text style={styles.section}>Personal information</Text>
            {renderFields(fieldGroups[0].fields.filter(([key]) => !["residentialAddress", "suburbOrTownship", "cityOrTown", "province", "postalCode"].includes(key)))}
          </View>
        ) : null}

        {currentStep === 1 ? (
          <View>
            <Text style={styles.section}>Partner and business information</Text>
            <Text style={styles.muted}>Choose whether you are applying as an individual or on behalf of a delivery business. Complete the business details that apply to you.</Text>
            {renderOptionGroup(optionGroups.find((group) => group.key === "applyingAs"))}
            {renderFields(fieldGroups[1].fields)}
          </View>
        ) : null}

        {currentStep === 2 ? (
          <View>
            <Text style={styles.section}>Residential address and service area</Text>
            {renderFields(fieldGroups[0].fields.filter(([key]) => ["residentialAddress", "suburbOrTownship", "cityOrTown", "province", "postalCode"].includes(key)))}
            <Text style={styles.subsection}>Preferred delivery area and availability</Text>
            {renderFields(fieldGroups[4].fields)}
          </View>
        ) : null}

        {currentStep === 3 ? (
          <View>
            <Text style={styles.section}>Vehicle details and compliance</Text>
            {renderOptionGroup(optionGroups.find((group) => group.key === "partnerType"))}
            {isMotorVehiclePartner ? renderOptionGroup(optionGroups.find((group) => group.key === "commercialDeliveryInsurance")) : null}
            {isBicyclePartner
              ? renderFields(
                  fieldGroups[2].fields.filter(([key]) => key === "vehicleType" || key === "vehicleOwner"),
                  { vehicleType: "Bicycle type / model", vehicleOwner: "Bicycle owner full name" },
                )
              : renderFields(fieldGroups[2].fields.filter(([key]) => key === "vehicleType" || key === "vehicleOwner"))}
            <View style={styles.group}>
              <Text style={styles.label}>
                {isBicyclePartner ? "Is the bicycle owned by you?" : "Is the vehicle owned by you?"}
                <Text style={styles.requiredMark}> *</Text>
              </Text>
              <View style={styles.chips}>
                <Pressable
                  onPress={() => update("vehicleOwnedByApplicant", true)}
                  style={[styles.chip, form.vehicleOwnedByApplicant === true && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, form.vehicleOwnedByApplicant === true && styles.chipTextSelected]}>Yes</Text>
                </Pressable>
                <Pressable
                  onPress={() => update("vehicleOwnedByApplicant", false)}
                  style={[styles.chip, form.vehicleOwnedByApplicant === false && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, form.vehicleOwnedByApplicant === false && styles.chipTextSelected]}>No</Text>
                </Pressable>
              </View>
              {form.vehicleOwnedByApplicant === false
                ? <Text style={styles.muted}>You must upload written permission from the owner before submitting.</Text>
                : null}
            </View>
            {isBicyclePartner
              ? <Text style={styles.muted}>Bicycle couriers must confirm bicycle ownership or provide the owner's permission, and have a helmet and reflective safety equipment.</Text>
              : null}
            {isMotorVehiclePartner
              ? renderFields(fieldGroups[2].fields.filter(([key]) => !["vehicleType", "vehicleOwner"].includes(key)))
              : null}
            {isMotorVehiclePartner ? renderToggleGroup({
              ...toggleGroups[0],
              fields: toggleGroups[0].fields.filter(([key]) => key !== "vehicleOwnedByApplicant"),
            }) : null}
          </View>
        ) : null}

        {currentStep === 4 ? (
          <View>
            <Text style={styles.section}>Delivery equipment and experience</Text>
            {isBicyclePartner
              ? <Text style={styles.muted}>A helmet and reflective / visibility equipment are required for bicycle courier safety.</Text>
              : null}
            {renderFields(fieldGroups[3].fields)}
            {renderToggleGroup(toggleGroups[1])}
            <Text style={styles.subsection}>Previous delivery experience</Text>
            {renderFields(fieldGroups[7].fields)}
            {renderToggleGroup(toggleGroups[2])}
          </View>
        ) : null}

        {currentStep === 5 ? (
          <View>
            <Text style={styles.section}>Banking and payment details</Text>
            {renderFields(fieldGroups[5].fields)}
            {application.maskedAccountNumber ? <Text style={styles.muted}>An encrypted bank account is already on file. Leave the account number blank to keep it unchanged.</Text> : null}
            <Text style={styles.section}>Emergency contact</Text>
            {renderFields(fieldGroups[6].fields)}
          </View>
        ) : null}

        {currentStep === 6 ? (
          <View>
            <Text style={styles.section}>Supporting documents</Text>
            <Text style={styles.muted}>Upload PDF, JPEG, PNG or WebP files. Only documents relevant to your delivery type and application category are shown. Items marked * are required before you can submit.</Text>
            {visibleDocumentTypes.map((item) => {
              const uploaded = (application.documents || []).filter((document) => document.documentType === item.type);
              return (
                <View key={item.type} style={styles.uploadCard}>
                  <View style={styles.uploadHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.documentName}>
                        {item.label}
                        {isDocumentRequired(item.type) ? <Text style={styles.requiredMark}> *</Text> : null}
                      </Text>
                      <Text style={styles.muted}>
                        {isDocumentRequired(item.type) ? "Required before submission" : item.note}
                      </Text>
                    </View>
                    <Pressable style={styles.uploadButton} onPress={() => uploadDocument(item.type)} disabled={uploadingType === item.type}>
                      {uploadingType === item.type ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.uploadButtonText}>Upload</Text>}
                    </Pressable>
                  </View>
                  {uploaded.map((document) => (
                    <View key={document.driverApplicationDocumentId} style={styles.documentRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.documentName}>{document.originalFileName}</Text>
                        <Text style={styles.muted}>Review: {document.verificationStatus}</Text>
                      </View>
                      {document.verificationStatus === "Pending" ? (
                        <Pressable onPress={() => removeDocument(document.driverApplicationDocumentId)}><Text style={styles.removeText}>Remove</Text></Pressable>
                      ) : null}
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        ) : null}

        {currentStep === 7 ? (
          <View>
            <Text style={styles.section}>Policies, declarations and electronic signature</Text>
            <Text style={styles.muted}>Open each current policy, read it, then acknowledge the exact version. Your acknowledgement is recorded with this application.</Text>
            {policiesError ? <Text style={styles.error}>{policiesError}</Text> : null}
            {policies.length === 0 && !policiesError ? <Text style={styles.muted}>There are currently no published policy documents requiring acknowledgement.</Text> : null}
            {policies.map((policy) => {
              const acknowledged = acknowledgedPolicyIds.includes(policy.policyDocumentId);
              return (
                <View key={policy.policyDocumentId} style={styles.uploadCard}>
                  <Text style={styles.documentName}>{policy.title}</Text>
                  <Text style={styles.muted}>Version {policy.version}</Text>
                  {policy.description ? <Text style={styles.body}>{policy.description}</Text> : null}
                  <Pressable
                    style={styles.uploadButton}
                    onPress={() => {
                      setViewedPolicyIds((current) => current.includes(policy.policyDocumentId) ? current : [...current, policy.policyDocumentId]);
                      router.push({ pathname: "/policy-reader", params: { id: String(policy.policyDocumentId) } });
                    }}
                  >
                    <Text style={styles.uploadButtonText}>OPEN AND READ POLICY</Text>
                  </Pressable>
                  <Pressable
                    style={styles.toggleRow}
                    disabled={!viewedPolicyIds.includes(policy.policyDocumentId)}
                    onPress={() => setAcknowledgedPolicyIds((current) => acknowledged
                      ? current.filter((id) => id !== policy.policyDocumentId)
                      : [...current, policy.policyDocumentId])}
                  >
                    <View style={[styles.checkbox, acknowledged && styles.checkboxSelected]}>{acknowledged ? <Text style={styles.checkmark}>✓</Text> : null}</View>
                    <Text style={styles.toggleLabel}>I have read and agree to this policy, version {policy.version}.<Text style={styles.requiredMark}> *</Text></Text>
                  </Pressable>
                </View>
              );
            })}
            {renderToggleGroup(toggleGroups[3])}
            {renderToggleGroup(toggleGroups[4])}
            <Text style={styles.subsection}>Electronic signature</Text>
            {renderFields(fieldGroups[8].fields)}
            <Text style={styles.muted}>Submitting does not guarantee acceptance. Your application will be reviewed by GrubnBite before you can accept deliveries.</Text>
          </View>
        ) : null}

        <View style={styles.stepActions}>
          {currentStep > 0 ? (
            <Pressable style={styles.secondaryButton} onPress={handlePrevious} disabled={saving || submitting}>
              <Text style={styles.secondaryText}>BACK</Text>
            </Pressable>
          ) : null}
          <Pressable style={[styles.primaryButton, (saving || submitting) && styles.disabled]} onPress={() => void saveDraft()} disabled={saving || submitting}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>SAVE DRAFT</Text>}
          </Pressable>
          {currentStep < 7 ? (
            <Pressable style={[styles.submitButton, (saving || submitting) && styles.disabled]} onPress={() => void handleContinue()} disabled={saving || submitting}>
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>SAVE AND CONTINUE</Text>}
            </Pressable>
          ) : showSubmitConfirmation ? (
            <View style={styles.confirmationCard}>
              <Text style={styles.confirmationText}>Submit your completed delivery partner application for administrator review? You will not be able to edit it unless the administrator requests additional information.</Text>
              <View style={styles.confirmationActions}>
                <Pressable style={styles.cancelSubmitButton} onPress={() => setShowSubmitConfirmation(false)} disabled={saving || submitting}>
                  <Text style={styles.cancelSubmitText}>CANCEL</Text>
                </Pressable>
                <Pressable
                  style={[styles.confirmSubmitButton, (saving || submitting) && styles.disabled]}
                  onPress={() => { setShowSubmitConfirmation(false); void handleSubmit(); }}
                  disabled={saving || submitting}
                >
                  {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>CONFIRM SUBMISSION</Text>}
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable style={[styles.submitButton, (saving || submitting) && styles.disabled]} onPress={() => setShowSubmitConfirmation(true)} disabled={saving || submitting}>
              <Text style={styles.primaryButtonText}>SUBMIT FOR APPROVAL</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 20, paddingTop: 24, paddingBottom: 50 },
  pageHeader: { backgroundColor: "#FFFFFF", paddingBottom: 18 },
  headerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  backText: { color: "#C2410C", fontSize: 14, fontWeight: "700" },
  reference: { color: "#64748B", fontSize: 12, marginTop: 5 },
  stepProgress: { color: NAVY, fontSize: 15, fontWeight: "800" },
  progressTrack: { height: 7, backgroundColor: "#E2E8F0", borderRadius: 8, overflow: "hidden", marginTop: 12 },
  progressFill: { height: 7, backgroundColor: ORANGE, borderRadius: 8 },
  helper: { color: MUTED, fontSize: 12, lineHeight: 18, marginTop: 10 },
  stepActions: { gap: 10, marginTop: 12 },
  title: { color: "#071B2C", fontSize: 25, fontWeight: "800" },
  section: { color: NAVY, fontSize: 18, fontWeight: "800", marginTop: 22, marginBottom: 12 },
  subsection: { color: NAVY, fontSize: 15, fontWeight: "800", marginBottom: 10 },
  group: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 14, marginBottom: 14 },
  field: { marginBottom: 13 },
  label: { color: NAVY, fontSize: 13, fontWeight: "700", marginBottom: 7 },
  requiredMark: { color: "#DC2626", fontWeight: "900" },
  requiredLegend: { color: "#475569", fontSize: 12, marginTop: 12 },
  input: { minHeight: 46, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#FFFFFF", color: NAVY },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 20, paddingVertical: 8, paddingHorizontal: 11 },
  chipSelected: { borderColor: ORANGE, backgroundColor: "#FFF7ED" },
  chipText: { color: "#475569", fontSize: 12, fontWeight: "600" },
  chipTextSelected: { color: "#C2410C" },
  toggleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, gap: 10 },
  checkbox: { width: 21, height: 21, borderWidth: 1, borderColor: "#94A3B8", borderRadius: 5, alignItems: "center", justifyContent: "center" },
  checkboxSelected: { backgroundColor: ORANGE, borderColor: ORANGE },
  checkmark: { color: "#FFFFFF", fontWeight: "900" },
  toggleLabel: { flex: 1, color: "#334155", fontSize: 13, lineHeight: 18 },
  uploadCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 11, padding: 13, marginBottom: 10 },
  uploadHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  uploadButton: { backgroundColor: NAVY, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9 },
  uploadButtonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
  documentName: { color: NAVY, fontSize: 13, fontWeight: "700" },
  documentRow: { borderTopWidth: 1, borderTopColor: "#E2E8F0", marginTop: 10, paddingTop: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  removeText: { color: "#B91C1C", fontWeight: "700", fontSize: 12 },
  muted: { color: MUTED, fontSize: 12, lineHeight: 18, marginTop: 4 },
  status: { color: "#C2410C", fontSize: 12, fontWeight: "700", marginTop: 6 },
  body: { color: "#475569", fontSize: 14, lineHeight: 22, marginTop: 10 },
  notice: { color: "#9A3412", backgroundColor: "#FFF7ED", borderRadius: 9, padding: 12, marginVertical: 10, lineHeight: 19 },
  error: { color: "#B91C1C", backgroundColor: "#FEE2E2", borderRadius: 9, padding: 12, marginVertical: 10, lineHeight: 19 },
  primaryButton: { minHeight: 50, backgroundColor: NAVY, borderRadius: 10, justifyContent: "center", alignItems: "center", marginTop: 20 },
  submitButton: { minHeight: 50, backgroundColor: ORANGE, borderRadius: 10, justifyContent: "center", alignItems: "center", marginTop: 10 },
  confirmationCard: { backgroundColor: "#FFF7ED", borderWidth: 1, borderColor: "#FDBA74", borderRadius: 10, padding: 14, marginTop: 12 },
  confirmationText: { color: NAVY, fontSize: 13, lineHeight: 20 },
  confirmationActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  cancelSubmitButton: { flex: 1, minHeight: 46, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  cancelSubmitText: { color: NAVY, fontWeight: "800", fontSize: 12 },
  confirmSubmitButton: { flex: 1, minHeight: 46, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, paddingHorizontal: 8 },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  secondaryButton: { minHeight: 46, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", borderRadius: 9, alignItems: "center", justifyContent: "center", marginTop: 18 },
  secondaryText: { color: NAVY, fontWeight: "700" },
  disabled: { opacity: 0.6 },
  center: { flex: 1, backgroundColor: "#F8FAFC", justifyContent: "center", alignItems: "center", padding: 24 },
});
