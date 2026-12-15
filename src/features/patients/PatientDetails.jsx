import { useEffect, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Navigate, Outlet, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import {
  Activity,
  AudioLines,
  CalendarPlus,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FileHeart,
  FileText,
  HeartHandshake,
  HeartPulse,
  Home,
  ImageUp,
  ListChecks,
  MessageSquare,
  NotebookPen,
  PhoneCall,
  Pill,
  Route,
  Stethoscope,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import useAskQuestion from "../../hooks/useAskQuestion";
import { addDischargePatientDate } from "../../redux/PatientSingleDateSlice";
import { clearChat, fetchPatientChat, fetchReferralRisk, setMode, restoreInitialChat } from "../../redux/chatSlice";
import { clearNotes, fetchDischargePlan } from "../../redux/notesSlice";
import RegisterCallModal from "./RegisterCallModal";
import UnregisterCallModal from "./UnregisterCallModal";
import UploadPlanModal from "./UploadPlanModal";
import OasisSocModal from "./OasisSocModal";
import TransitionCarePlanModal from "./TransitionCarePlanModal";
import EditTemplate from "../../components/EditTemplate";
import useCan from "../../hooks/useCan";
import WellnessCheckInPanel from "../wellness/WellnessCheckInPanel";
import WellnessCaregiverPanel from "../wellness/WellnessCaregiverPanel";
import WellnessQuestionsPanel from "../wellness/WellnessQuestionsPanel";
import AppointmentsPanel from "../appointments/AppointmentsPanel";
import PatientTimelinePanel from "../timeline/PatientTimelinePanel";
import PhysicianAmbientAiPanel from "./PhysicianAmbientAiPanel";
import VisitPrepPanel from "../previsit/VisitPrepPanel";
import TherapyProgressNotePanel from "./TherapyProgressNotePanel";
import SendMessageModal from "./SendMessageModal";
// import Cms485Modal from "../cms485/Cms485Modal";
import Cms485FormModal from "../cms485/Cms485FormModal";
import PatientActionsMobile from "./PatientActionsMobile";
import DeleteConfirmModal from "./DeleteConfirmModal";
import useDeletePatientDocument from "../../hooks/useDeletePatientDocument";
import usePatientMeta from "../../hooks/usePatientMeta";
import { CONSOLIDATED_DOC, SEARCH_MIN_ITEMS, filterDocs } from "../../utils/docSearch";

const MOBILE_MAIN_ACTIONS = {
  caregiver: ["documents", "medication", "notes"],
  physician: ["notes", "ambientAi", "timeline"],
  patient: ["documents", "medication", "wellness"],
};

let DOCUMENT_ITEMS = [];

const NOTES_ITEMS = [
  { label: "Create Visit Notes AI", roles: ["caregiver"] },
  { label: "Create Discharge Plan AI", roles: ["physician"] },
  // { label: "Create Handoff Note AI", roles: ["physician"] },
]; //"Create Visit Notes"

// AI (ambient) note menu label -> ?kind= for the visit-notes-ai route
const AI_NOTE_KINDS = {
  "Create Discharge Plan AI": "discharge",
  "Create Handoff Note AI": "handoff",
};

const PLAN_ITEMS = ["Nursing Plan", "Transition-Care Plan"];

const FORMS_ITEMS = ["CMS-485", "OASIS-FU", "OASIS-ROC", "OASIS-SOC", "OASIS-DAH", "OASIS-TRN"];

const UPLOAD_ITEMS = [{ label: "Upload PDF" }, { label: "Upload Image" }];

const byRole = (items, role) => items.filter((item) => !item.roles || item.roles.includes(role)).map((item) => item.label);

function DropdownButton({ label, items, onItemClick, onItemDelete, open, onToggle, onClose, disabled }) {
  const boxRef = useRef(null);
  const [search, setSearch] = useState("");
  const showSearch = items.length >= SEARCH_MIN_ITEMS;
  const shownItems = filterDocs(items, search);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (!boxRef.current?.contains(e.target)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={disabled ? undefined : onToggle}
        className={
          disabled
            ? "flex cursor-not-allowed items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-300"
            : "flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
        }
      >
        {label}
        <ChevronDown size={14} className="text-gray-400" />
      </button>
      {!disabled && open && (
        <div className="absolute right-0 top-full z-10 mt-1 flex h-60 w-52 flex-col rounded-md border border-gray-200 bg-white text-sm shadow-md">
          {showSearch && (
            <div className="border-b border-gray-100 p-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search doc name or date"
                autoFocus
                className="w-full rounded-md border border-gray-200 px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>
          )}
          <ul className="flex-1 overflow-y-auto py-1">
            {shownItems.length === 0 && <li className="px-3 py-3 text-center text-xs text-gray-400">No documents found</li>}
            {shownItems.map((item) => (
              <li key={item} className="group flex items-center gap-1 px-3 py-1.5 text-gray-600 hover:bg-gray-50">
                <span
                  onClick={() => {
                    onClose();
                    onItemClick?.(item);
                  }}
                  className="flex-1 cursor-pointer"
                >
                  {item}
                </span>
                {onItemDelete && item !== CONSOLIDATED_DOC && (
                  <button
                    type="button"
                    title="Delete this document"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose();
                      onItemDelete(item);
                    }}
                    className="shrink-0 text-gray-300 hover:text-red-600"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function PatientDetails() {
  const { askQuestion } = useAskQuestion();
  const navigate = useNavigate();
  const shellContext = useOutletContext();
  const dispatch = useDispatch();
  const [showCallModal, setShowCallModal] = useState(false);
  const [showUnregisterModal, setShowUnregisterModal] = useState(false);
  const [uploadModalMode, setUploadModalMode] = useState(null);
  const [showOasisSocModal, setShowOasisSocModal] = useState(false);
  const [showTransitionCareModal, setShowTransitionCareModal] = useState(false);
  const [showEditTemplateModal, setShowEditTemplateModal] = useState(false);
  const [showSendMessageModal, setShowSendMessageModal] = useState(false);

  // ?panel=/&tab= (set by useOpenPatientDetail, e.g. a dashboard card) picks
  // which panel opens on load instead of always landing on the default
  // record tab. Read once on mount — same "search param decides the initial
  // view" idiom VisitNotesAI already uses for ?kind=.
  const [searchParams] = useSearchParams();
  const [activePanel, setActivePanel] = useState(() => searchParams.get("panel"));

  // ?tab= stays in the URL after a deep link, so the Wellness Check-in button
  // needs its own tab state plus a remount key — otherwise it re-lands on the
  // deep-linked tab, or does nothing at all when the panel is already open.
  const [wellnessTab, setWellnessTab] = useState(() => searchParams.get("tab"));
  const [wellnessKey, setWellnessKey] = useState(0);

  const openWellnessCheckIn = () => {
    setActivePanel("wellness");
    setWellnessTab("checkin");
    setWellnessKey((k) => k + 1);
  };

  // Same stale-?tab= issue as Wellness: Book Physician Visit must always
  // land on "book", not whatever tab a prior deep link left in the URL.
  const [appointmentsTab, setAppointmentsTab] = useState(() => searchParams.get("tab"));
  const [appointmentsKey, setAppointmentsKey] = useState(0);

  // Set only when the wellness alert sent the patient to booking, so a
  // confirmed booking hands them back to the check-in they left.
  const [cameFromWellness, setCameFromWellness] = useState(false);

  const openBookAppointment = (fromWellness = false) => {
    setCameFromWellness(fromWellness === true);
    setActivePanel("appointments");
    setAppointmentsTab("book");
    setAppointmentsKey((k) => k + 1);
  };

  const handleBooked = () => {
    setCameFromWellness(false);
    openWellnessCheckIn();
  };

  const [visitPrepStep, setVisitPrepStep] = useState(null);
  const openExamPlan = () => {
    setVisitPrepStep("exam");
    setActivePanel("visitPrep");
  };
  const openVisitPrep = () => {
    setVisitPrepStep("brief");
    setActivePanel("visitPrep");
  };

  const [homeKey, setHomeKey] = useState(0);
  const [openDropdown, setOpenDropdown] = useState(null);
  const toggleDropdown = (label) => setOpenDropdown((cur) => (cur === label ? null : label));
  const singleData = useSelector((state) => state.patientsingledata?.value);
  const initialPayload = useSelector((state) => state.askQ?.initialPayload);
  const patient = singleData?.patient;
  const type = patient?.type;
  const auth = useSelector((state) => state.auth?.value) || {};
  const role = auth.role || "caregiver";
  const caregiverName = `${auth.first_name || ""} ${auth.last_name || ""}`.trim() || auth.name || auth.username || "";

  const { dob, age, gender } = usePatientMeta(patient?.name);
  const metaLine = [age != null && `${age} yrs`, gender, dob && ` ${dob}`].filter(Boolean).join(" · ");
  const metaTitle = [age != null && `${age} yrs`, gender, dob && `DOB ${dob}`].filter(Boolean).join(" · ");
  const isCallRegistered = patient?.raw?.call_registered;

  const canDocuments = useCan("documents");
  const canDeleteDocument = useCan("deleteDocument");
  const [deleteDocTarget, setDeleteDocTarget] = useState(null);
  const { remove: deleteDoc, isPending: deletePending, errorMessage: deleteError, reset: resetDelete } = useDeletePatientDocument();
  const documentsLabel = role === "patient" ? "Documents" : "Intake Summaries";
  const canPlan = useCan("plan");
  const canForms = useCan("forms");
  const canUpload = useCan("upload");
  const canMmta = useCan("mmta");
  const canRegisterCall = useCan("registerCall");
  const canMedicationAlerts = useCan("medicationAlerts");
  const canMedication = useCan("medication");
  const canPatientJourney = useCan("patientJourney");
  const canNotes = useCan("notes");
  const canCreateCarePlan = useCan("createCarePlan");
  const canWellnessCheckIn = useCan("wellnessCheckIn");
  const canBookAppointment = useCan("bookAppointment");
  const canWellnessCheckInReport = useCan("wellnessCheckInReport");
  const canWellnessQuestionEditor = useCan("wellnessQuestionEditor");
  const canCreateProgressNote = useCan("createProgressNotes");
  const canTimeline = useCan("timeline");
  const canSendMessage = useCan("sendMessage");
  const canAmbientVisitNotes = useCan("ambientVisitNotes");
  const canCms485 = useCan("cms485");
  const canVisitPrep = useCan("visitPrep");
  const canReferralRisk = useCan("referralRisk");
  const [showCms485Modal, setShowCms485Modal] = useState(false);

  if (!patient) return <Navigate to="/app/dashboard" replace />;

  if (type === "Uploaded") {
    DOCUMENT_ITEMS = patient?.raw?.data?.map((item) => item?.dates) || [];
  } else {
    DOCUMENT_ITEMS = [...(patient.details || [])];
  }

  const handleHome = () => {
    setActivePanel(null);
    dispatch(restoreInitialChat());
    if (initialPayload) dispatch(addDischargePatientDate(initialPayload));
    setHomeKey((k) => k + 1);
    navigate(".");
  };

  const isLastDoc = DOCUMENT_ITEMS.filter((d) => d !== CONSOLIDATED_DOC).length <= 1;

  const handleConfirmDeleteDocument = () => {
    const doc = patient?.raw?.data?.find((d) => d.dates === deleteDocTarget);
    deleteDoc(
      {
        patient_name: singleData?.patient_name,
        patient_type: doc?.patient_type || singleData?.patient_type,
        patient_date: deleteDocTarget,
      },
      {
        onSuccess: () => {
          const wasOpen = singleData?.dates === deleteDocTarget || singleData?.patient_collection === deleteDocTarget;
          setDeleteDocTarget(null);
          if (wasOpen) handleHome();
        },
      }
    );
  };

  const handleUploadItemClick = (item) => {
    if (item === "Upload PDF") setUploadModalMode("pdf");
    if (item === "Upload Image") setUploadModalMode("scan");
  };

  const handlePlanItemClick = (item) => {
    if (item === "Transition-Care Plan") setShowTransitionCareModal(true);
  };

  const handleFormsItemClick = (item) => {
    if (item === "OASIS-SOC") setShowOasisSocModal(true);
  };

  const handleNotesItemClick = (item) => {
    if (item === "Create Visit Notes") {
      setActivePanel(null);
      dispatch(clearNotes());
      dispatch(
        fetchDischargePlan({
          action: "get_template",
          patient_name: singleData?.patient_name,
          patient_type: singleData?.patient_type,
        })
      );
      navigate("visit-notes");
    }
    if (item === "Create Visit Notes AI" || item in AI_NOTE_KINDS) {
      setActivePanel(null);
      const kind = AI_NOTE_KINDS[item];
      navigate(kind ? { pathname: "visit-notes-ai", search: `?kind=${kind}` } : "visit-notes-ai");
    }
    if (item === "Edit Visit Template") {
      setShowEditTemplateModal(true);
    }
  };

  const handleRegisterCall = () => (isCallRegistered ? setShowUnregisterModal(true) : setShowCallModal(true));

  const handleMedication = () => {
    setActivePanel(null);
    dispatch(clearChat());
    dispatch(setMode("medication"));
    askQuestion(
      "What specific medications were prescribed to the patient, along with their intended uses, potential side effects and Medication schedule in tabular format?",
      {
        dates: "Consolidated Med Summary",
        patient_collection: "Consolidated Med Summary",
        patient_date: "Consolidated Med Summary",
      }
    );
    navigate(".");
  };

  const handleCarePlan = () => {
    setActivePanel(null);
    navigate("care-plan");
  };

  const latestReferralDoc = (patient?.raw?.data || [])
    .filter((d) => d?.patient_type?.toLowerCase() === "referral" && d?.dates)
    .sort((a, b) => b.dates.localeCompare(a.dates))[0];

  const handleReferral = () => {
    if (!latestReferralDoc) return;
    const payload = {
      ...singleData,
      patient_type: latestReferralDoc.patient_type,
      dates: latestReferralDoc.dates,
      patient_date: latestReferralDoc.dates,
    };
    setActivePanel(null);
    dispatch(clearChat());
    dispatch(addDischargePatientDate(payload));
    dispatch(
      fetchReferralRisk({
        patient_name: payload.patient_name,
        patient_type: payload.patient_type,
        patient_date: payload.patient_date,
        dates: payload.dates,
        refresh: false,
      })
    );
    navigate(".", { state: { tab: "summary" } });
  };

  const handleDocumentClick = (item) => {
    let payload = null;
    if (type === "Uploaded") {
      const doc = patient?.raw?.data?.find((d) => d.dates === item);
      payload = {
        ...singleData,
        dates: item,
        patient_date: item,
        patient_type: doc?.patient_type || singleData?.patient_type,
      };
    } else {
      payload = { ...singleData, patient_collection: item };
    }

    setActivePanel(null);
    dispatch(clearChat());
    dispatch(addDischargePatientDate(payload));
    dispatch(fetchPatientChat(payload));
    navigate(".", { state: { tab: "summary" } });
  };

  const uploadItems = byRole(UPLOAD_ITEMS, role);
  const mobileActions = [
    {
      key: "documents",
      label: role === "patient" ? "Documents" : "Intake summaries",
      icon: FileText,
      group: "Documents",
      show: canDocuments,
      items: DOCUMENT_ITEMS,
      onItemClick: handleDocumentClick,
      onItemDelete: canDeleteDocument && type === "Uploaded" ? setDeleteDocTarget : undefined,
      canDeleteItem: (item) => item !== CONSOLIDATED_DOC,
    },
    {
      key: "referral",
      label: "Referral",
      icon: Activity,
      group: "Documents",
      show: canReferralRisk,
      disabled: !latestReferralDoc,
      onClick: handleReferral,
    },
    {
      key: "notes",
      label: "Visit notes",
      icon: NotebookPen,
      group: "Care",
      show: canNotes,
      items: byRole(NOTES_ITEMS, role),
      onItemClick: handleNotesItemClick,
    },
    {
      key: "uploadPdf",
      label: uploadItems[0],
      icon: Upload,
      group: "Documents",
      show: canUpload && Boolean(uploadItems[0]),
      onClick: () => handleUploadItemClick(uploadItems[0]),
    },
    {
      key: "uploadImage",
      label: uploadItems[1],
      icon: ImageUp,
      group: "Documents",
      show: canUpload && Boolean(uploadItems[1]),
      onClick: () => handleUploadItemClick(uploadItems[1]),
    },
    {
      key: "cms485",
      label: "Plan of care (485)",
      icon: FileHeart,
      group: "Documents",
      show: canCms485,
      disabled: !singleData?.patient_name,
      onClick: () => setShowCms485Modal(true),
    },
    { key: "medication", label: "Medication", icon: Pill, group: "Care", show: canMedication, onClick: handleMedication },
    { key: "carePlan", label: "Care plan", icon: HeartHandshake, group: "Care", show: canCreateCarePlan, onClick: handleCarePlan },
    { key: "mmta", label: "MMTA", icon: ClipboardList, group: "Care", show: canMmta, onClick: () => navigate("mmta") },
    { key: "plan", label: "Plan", icon: ListChecks, group: "Care", show: canPlan, disabled: true, onClick: () => {} },
    { key: "wellness", label: "Wellness check-in", icon: HeartPulse, group: "Care", show: canWellnessCheckIn, onClick: openWellnessCheckIn },
    {
      key: "bookVisit",
      label: "Book physician visit",
      icon: CalendarPlus,
      group: "Care",
      show: canBookAppointment,
      onClick: () => openBookAppointment(),
    },
    { key: "timeline", label: "Patient journey", icon: Route, group: "Care", show: canTimeline, onClick: () => setActivePanel("timeline") },
    {
      key: "ambientAi",
      label: "Ambient AI",
      icon: AudioLines,
      group: "Care",
      show: canAmbientVisitNotes,
      onClick: () => setActivePanel("ambientAi"),
    },
    {
      key: "visitPrep",
      label: "Visit Prep",
      icon: Stethoscope,
      group: "Care",
      show: canVisitPrep,
      onClick: openVisitPrep,
    },
    {
      key: "wellnessReport",
      label: "Wellness report",
      icon: ClipboardCheck,
      group: "Care",
      show: canWellnessCheckInReport,
      onClick: () => setActivePanel("wellnessReport"),
    },
    {
      key: "wellnessQuestions",
      label: "Wellness questions",
      icon: ListChecks,
      group: "Care",
      show: canWellnessQuestionEditor,
      onClick: () => setActivePanel("wellnessQuestions"),
    },
    {
      key: "sendMessage",
      label: "Send message",
      icon: MessageSquare,
      group: "Contact",
      show: canSendMessage,
      onClick: () => setShowSendMessageModal(true),
    },
    {
      key: "registerCall",
      label: isCallRegistered ? "Unregister med adherence call" : "Med adherence call",
      icon: PhoneCall,
      group: "Contact",
      show: canRegisterCall && type === "Uploaded",
      onClick: handleRegisterCall,
    },
  ];

  return (
    <div className="flex h-full flex-col gap-4 compact:gap-1">
      <div className="grid grid-cols-1 items-center justify-between gap-3 md:grid-cols-4">
        <div className="col-span-1 hidden items-center h-16 gap-2 rounded-lg border border-gray-200 bg-white p-2 md:flex">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100">
            <User size={18} className="text-gray-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-gray-800">{patient?.name || "Patient"}</h2>
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
              </span>
            </div>
            {metaLine && (
              <p className="mt-0.5 truncate text-xs text-gray-500" title={metaTitle}>
                {metaLine}
              </p>
            )}
            {/* <p className="text-xs  text-gray-500">Caregiver name: {caregiverName}</p> */}
          </div>
        </div>

        <PatientActionsMobile actions={mobileActions} mainKeys={MOBILE_MAIN_ACTIONS[role] || MOBILE_MAIN_ACTIONS.caregiver} onHome={handleHome} />

        <div className="hidden flex-wrap gap-2 col-span-1 text-xs md:col-span-3 lg:flex">
          <button
            type="button"
            onClick={handleHome}
            title="Back to default view"
            className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
          >
            <Home size={14} />
            Home
          </button>
          {canDocuments && (
            <DropdownButton
              label={documentsLabel}
              items={DOCUMENT_ITEMS}
              onItemClick={handleDocumentClick}
              onItemDelete={canDeleteDocument && type === "Uploaded" ? setDeleteDocTarget : undefined}
              open={openDropdown === documentsLabel}
              onToggle={() => toggleDropdown(documentsLabel)}
              onClose={() => setOpenDropdown(null)}
            />
          )}
          {canReferralRisk && (
            <span title={latestReferralDoc ? "Hospitalization risk from the latest Referral" : "No Referral document"}>
              <button
                type="button"
                onClick={handleReferral}
                disabled={!latestReferralDoc}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:pointer-events-none disabled:bg-gray-50 disabled:text-gray-300"
              >
                Referral
              </button>
            </span>
          )}
          {canNotes && (
            <DropdownButton
              label="Visit Notes"
              items={byRole(NOTES_ITEMS, role)}
              onItemClick={handleNotesItemClick}
              open={openDropdown === "Notes"}
              onToggle={() => toggleDropdown("Notes")}
              onClose={() => setOpenDropdown(null)}
            />
          )}
          {canPlan && (
            <DropdownButton
              label="Plan"
              items={PLAN_ITEMS}
              onItemClick={handlePlanItemClick}
              open={openDropdown === "Plan"}
              onToggle={() => toggleDropdown("Plan")}
              onClose={() => setOpenDropdown(null)}
              disabled
            />
          )}
          {/* {canForms && (
            <DropdownButton
              label="Forms"
              items={FORMS_ITEMS}
              onItemClick={handleFormsItemClick}
              open={openDropdown === "Forms"}
              onToggle={() => toggleDropdown("Forms")}
              onClose={() => setOpenDropdown(null)}
            />
          )} */}
          {canUpload && (
            <DropdownButton
              label="Upload"
              items={byRole(UPLOAD_ITEMS, role)}
              onItemClick={handleUploadItemClick}
              open={openDropdown === "Upload"}
              onToggle={() => toggleDropdown("Upload")}
              onClose={() => setOpenDropdown(null)}
            />
          )}
          {canCms485 && (
            <button
              type="button"
              onClick={() => setShowCms485Modal(true)}
              disabled={!singleData?.patient_name}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Plan of Care (485)
            </button>
          )}
          {canMmta && (
            <button
              type="button"
              onClick={() => navigate("mmta")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              MMTA
            </button>
          )}
          {canRegisterCall && type === "Uploaded" && (
            <div className="group relative">
              <button
                type="button"
                onClick={handleRegisterCall}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
              >
                {isCallRegistered ? "Unregister Med Adherence Call" : "Med Adherence Call"}
              </button>
              <div
                role="tooltip"
                className="pointer-events-none invisible absolute right-0 top-full z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-md bg-gray-800 px-3 py-2 text-xs leading-snug text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
              >
                Use this to set up a daily automated call to the patient that collects information about the medications they have taken. You will get
                a report of missed critical medications so that an intervention can be started.
              </div>
            </div>
          )}
          {/* {canMedicationAlerts && (
            <button type="button" className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
              Medication Alerts
            </button>
          )} */}
          {canSendMessage && (
            <button
              type="button"
              onClick={() => setShowSendMessageModal(true)}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Send Message
            </button>
          )}
          {/* <button type="button" className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
            Call Reports
          </button> */}
          {canMedication && (
            <button
              type="button"
              onClick={handleMedication}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Medication
            </button>
          )}
          {/* {canPatientJourney && (
            <button type="button" className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
              Patient Journey
            </button>
          )} */}
          {canCreateCarePlan && (
            <button
              type="button"
              onClick={handleCarePlan}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Care Plan
            </button>
          )}
          {canWellnessCheckIn && (
            <button
              type="button"
              onClick={openWellnessCheckIn}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Wellness Check-in
            </button>
          )}

          {canBookAppointment && (
            <button
              type="button"
              onClick={openBookAppointment}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Book Physician Visit
            </button>
          )}

          {canTimeline && (
            <button
              type="button"
              onClick={() => setActivePanel("timeline")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Patient journey
            </button>
          )}

          {canAmbientVisitNotes && (
            <button
              type="button"
              onClick={() => setActivePanel("ambientAi")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Ambient AI
            </button>
          )}

          {canVisitPrep && (
            <button
              type="button"
              onClick={openVisitPrep}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Visit Prep
            </button>
          )}

          {canWellnessCheckInReport && (
            <button
              type="button"
              onClick={() => setActivePanel("wellnessReport")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Wellness Check-in Report
            </button>
          )}

          {canWellnessQuestionEditor && (
            <button
              type="button"
              onClick={() => setActivePanel("wellnessQuestions")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Wellness Check-in Questions
            </button>
          )}
          {/* {canCreateProgressNote && (
            <button
              type="button"
              onClick={() => setActivePanel("createProgress")}
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Create Progress Note
            </button>
          )} */}
        </div>
      </div>

      {activePanel === "wellness" ? (
        <WellnessCheckInPanel
          key={wellnessKey}
          initialTab={wellnessTab}
          onRequestVisit={canBookAppointment ? () => openBookAppointment(true) : undefined}
        />
      ) : activePanel === "appointments" ? (
        <AppointmentsPanel key={appointmentsKey} initialTab={appointmentsTab} onBooked={cameFromWellness ? handleBooked : undefined} />
      ) : activePanel === "wellnessReport" ? (
        <WellnessCaregiverPanel />
      ) : activePanel === "wellnessQuestions" ? (
        <WellnessQuestionsPanel patientName={patient?.name} />
      ) : activePanel === "timeline" ? (
        <PatientTimelinePanel />
      ) : activePanel === "ambientAi" ? (
        <PhysicianAmbientAiPanel onOpenExamPlan={canVisitPrep ? openExamPlan : undefined} />
      ) : activePanel === "visitPrep" ? (
        <VisitPrepPanel
          patientName={singleData?.patient_name}
          initialStep={visitPrepStep || searchParams.get("tab")}
          onOpenAmbientAi={() => setActivePanel("ambientAi")}
        />
      ) : activePanel === "createProgress" ? (
        <TherapyProgressNotePanel patientName={patient?.name} />
      ) : (
        <Outlet key={homeKey} context={shellContext} />
      )}

      {showCallModal && <RegisterCallModal onClose={() => setShowCallModal(false)} />}
      {showUnregisterModal && <UnregisterCallModal onClose={() => setShowUnregisterModal(false)} />}
      {uploadModalMode && <UploadPlanModal mode={uploadModalMode} onClose={() => setUploadModalMode(null)} />}
      {showOasisSocModal && <OasisSocModal patientName={patient?.name} onClose={() => setShowOasisSocModal(false)} />}
      {showTransitionCareModal && <TransitionCarePlanModal patientName={patient?.name} onClose={() => setShowTransitionCareModal(false)} />}
      {showEditTemplateModal && <EditTemplate onClose={() => setShowEditTemplateModal(false)} />}
      {showSendMessageModal && <SendMessageModal onClose={() => setShowSendMessageModal(false)} />}
      {/* {showCms485Modal && (
        <Cms485Modal
          patient={{
            patient_name: singleData?.patient_name,
            patient_type: singleData?.patient_type,
            dates: "Consolidated Med Summary",
          }}
          onClose={() => setShowCms485Modal(false)}
        />
      )} */}
      {showCms485Modal && (
        <Cms485FormModal
          patient={{
            patient_name: singleData?.patient_name,
            patient_type: singleData?.patient_type,
            dates: "Consolidated Med Summary",
          }}
          onClose={() => setShowCms485Modal(false)}
        />
      )}
      {deleteDocTarget && isLastDoc && (
        <DeleteConfirmModal
          title="Can't Delete"
          message={`This is the last document for ${
            patient?.name || "this patient"
          }. To remove this patient, use Delete Patient from the Patients list.`}
          onCancel={() => setDeleteDocTarget(null)}
        />
      )}
      {deleteDocTarget && !isLastDoc && (
        <DeleteConfirmModal
          title="Delete Document"
          message={`Delete "${deleteDocTarget}" for ${patient?.name || "this patient"}? This cannot be undone.`}
          pending={deletePending}
          error={deleteError}
          onCancel={() => {
            resetDelete();
            setDeleteDocTarget(null);
          }}
          onConfirm={handleConfirmDeleteDocument}
        />
      )}
    </div>
  );
}
