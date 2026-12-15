export const ALL_ROLES = ["caregiver", "physician", "patient"];
// const CLINICIAN_ROLES = ["caregiver", "physician"];

export const FEATURE_ROLES = {
  addPatient: ["caregiver", "physician"],
  notes: ["caregiver", "physician"],
  documents: ALL_ROLES,
  plan: ["caregiver", "patient"],
  forms: ["caregiver"],
  cms485: ["caregiver"],
  upload: ALL_ROLES,
  deleteDocument: ["caregiver", "physician"],
  deletePatient: ["caregiver", "physician"],
  mmta: ["caregiver"],
  registerCall: ["caregiver"],
  // medicationAlerts: ["caregiver", "physician"],
  medicationAlerts: ["caregiver"],
  medication: ["caregiver", "patient"],
  patientJourney: ["caregiver"],
  createCarePlan: ["caregiver", "physician"],
  wellnessCheckIn: ["patient"],
  bookAppointment: ["patient"],
  wellnessCheckInReport: ["caregiver"],
  wellnessQuestionEditor: ["physician"],
  createProgressNotes: ["physician"],
  timeline: ["physician"],
  ambientVisitNotes: ["caregiver", "physician"],
  sendMessage: ["caregiver", "physician"],
  visitPrep: ["physician"],
  referralRisk: ["caregiver", "physician"],
};

export const canUseFeature = (role, key) => (FEATURE_ROLES[key] || ALL_ROLES).includes(role);
