import { useEffect, Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider, AuthProvider, DataProvider } from "@/contexts";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Toaster, notify } from "@/components/ui/toast";
import { AdminLayout, FinanceLayout, PresidentLayout, ScientifiqueLayout, ManagerLayout, VisiteursLayout } from "@/components/layout";

const CellReport = lazy(() => import("@/pages/CellReporting").then(m => ({ default: m.CellReport })));
const ReportMonitor = lazy(() => import("@/pages/CellReporting").then(m => ({ default: m.ReportMonitor })));
const PublicRegistration = lazy(() => import("@/pages/PublicRegistration").then((module) => ({ default: module.PublicRegistration })));
const MemberRegistration = lazy(() => import("@/pages/MemberRegistration").then((module) => ({ default: module.MemberRegistration })));
const BureauRegistration = lazy(() => import("@/pages/BureauRegistration").then((module) => ({ default: module.BureauRegistration })));
const BureauAccounts = lazy(() => import("@/pages/manager/BureauAccounts").then((module) => ({ default: module.BureauAccounts })));
const ChangePassword = lazy(() => import("@/pages/ChangePassword").then((module) => ({ default: module.ChangePassword })));
const Login = lazy(() => import("@/pages/Login").then((module) => ({ default: module.Login })));
const Dashboard = lazy(() => import("@/pages/Dashboard").then((module) => ({ default: module.Dashboard })));
const RegistrationManagement = lazy(() => import("@/pages/RegistrationManagement").then((module) => ({ default: module.RegistrationManagement })));
const PepiniereList = lazy(() => import("@/pages/PepiniereList").then((module) => ({ default: module.PepiniereList })));
const InPersonRegistration = lazy(() => import("@/pages/InPersonRegistration").then((module) => ({ default: module.InPersonRegistration })));
const Corbeille = lazy(() => import("@/pages/Corbeille").then((module) => ({ default: module.Corbeille })));
const BadgeManagement = lazy(() => import("@/pages/BadgeManagement").then((module) => ({ default: module.BadgeManagement })));
const CertificateManagement = lazy(() => import("@/pages/CertificateManagement").then((module) => ({ default: module.CertificateManagement })));
const Exports = lazy(() => import("@/pages/Exports").then((module) => ({ default: module.Exports })));
const ConfigDortoirs = lazy(() => import("@/pages/ConfigDortoirs").then((module) => ({ default: module.ConfigDortoirs })));
const FinanceDashboard = lazy(() => import("@/pages/finance/FinanceDashboard").then((module) => ({ default: module.FinanceDashboard })));
const FinanceStats = lazy(() => import("@/pages/finance/FinanceStats").then((module) => ({ default: module.FinanceStats })));
const PaymentValidation = lazy(() => import("@/pages/finance/PaymentValidation").then((module) => ({ default: module.PaymentValidation })));
const PaymentList = lazy(() => import("@/pages/finance/PaymentList").then((module) => ({ default: module.PaymentList })));
const Caisse = lazy(() => import("@/pages/finance/Caisse"));
const PaymentSummary = lazy(() => import("@/pages/finance/PaymentSummary").then((module) => ({ default: module.PaymentSummary })));
const Preinscription = lazy(() => import("@/pages/finance/Preinscription").then((module) => ({ default: module.Preinscription })));
const PresidentRegistration = lazy(() => import("@/pages/president/PresidentRegistration").then((module) => ({ default: module.PresidentRegistration })));
const PresidentPayments = lazy(() => import("@/pages/president/PresidentPayments").then((module) => ({ default: module.PresidentPayments })));
const PresidentDashboard = lazy(() => import("@/pages/president/PresidentDashboard").then((module) => ({ default: module.PresidentDashboard })));
const RegistrationDetail = lazy(() => import("@/pages/president/RegistrationDetail").then((module) => ({ default: module.RegistrationDetail })));
const AllRegistrations = lazy(() => import("@/pages/president/AllRegistrations").then((module) => ({ default: module.AllRegistrations })));
const SectionDashboard = lazy(() => import("@/pages/president/SectionDashboard.jsx").then((module) => ({ default: module.SectionDashboard })));
const SectionRegistrations = lazy(() => import("@/pages/president/SectionRegistrations.jsx").then((module) => ({ default: module.SectionRegistrations })));
const ScientifiqueDashboard = lazy(() => import("@/pages/scientifique/ScientifiqueDashboard").then((module) => ({ default: module.ScientifiqueDashboard })));
const DossiersSections = lazy(() => import("@/pages/scientifique/DossiersSections").then((module) => ({ default: module.DossiersSections })));
const TestEntree = lazy(() => import("@/pages/scientifique/TestEntree").then((module) => ({ default: module.TestEntree })));
const GestionNotes = lazy(() => import("@/pages/scientifique/GestionNotes").then((module) => ({ default: module.GestionNotes })));
const ListeClasses = lazy(() => import("@/pages/scientifique/ListeClasses").then((module) => ({ default: module.ListeClasses })));
const ConfigClasses = lazy(() => import("@/pages/scientifique/ConfigClasses").then((module) => ({ default: module.ConfigClasses })));
const GestionBulletins = lazy(() => import("@/pages/scientifique/GestionBulletins").then((module) => ({ default: module.default })));
const ManagerRegistrations = lazy(() => import("@/pages/manager/ManagerRegistrations").then((module) => ({ default: module.ManagerRegistrations })));
const ManagerDashboard = lazy(() => import("@/pages/manager/ManagerDashboard").then((module) => ({ default: module.ManagerDashboard })));
const PresidentsManagement = lazy(() => import("@/pages/manager/PresidentsManagement").then((module) => ({ default: module.PresidentsManagement })));
const PresidentDetails = lazy(() => import("@/pages/manager/PresidentDetails").then((module) => ({ default: module.PresidentDetails })));
const ScanPhoto = lazy(() => import("@/pages/ScanPhoto").then((module) => ({ default: module.ScanPhoto })));
const VisiteursDashboard = lazy(() => import("@/pages/visiteurs/VisiteursDashboard").then((module) => ({ default: module.VisiteursDashboard })));
const VisiteurForm = lazy(() => import("@/pages/visiteurs/VisiteurForm").then((module) => ({ default: module.VisiteurForm })));
const VisiteursList = lazy(() => import("@/pages/visiteurs/VisiteursList").then((module) => ({ default: module.VisiteursList })));
const EnqueteSubstances = lazy(() => import("@/pages/EnqueteSubstances").then((module) => ({ default: module.EnqueteSubstances })));

function App() {
  useEffect(() => {
    const nativeAlert = window.alert;

    window.alert = (message) => {
      notify.warning(String(message), {
        title: "Notification",
        duration: 5000,
      });
    };

    return () => {
      window.alert = nativeAlert;
    };
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <DataProvider>
          <BrowserRouter>
            <Toaster defaultPosition="bottom-center" />
            <Suspense
              fallback={
                <div className="min-h-screen w-full flex items-center justify-center bg-background-light dark:bg-background-dark">
                  <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<PublicRegistration />} />
                <Route path="/inscription" element={<PublicRegistration />} />
                <Route path="/inscription-membre" element={<MemberRegistration />} />
                <Route path="/inscription-invite" element={<MemberRegistration key="invite" guests />} />
                <Route path="/rapport-cellule" element={<CellReport />} />
                <Route path="/monitoring" element={<ReportMonitor />} />
                <Route path="/login" element={<Login />} />
                <Route path="/inscription-bureau" element={<BureauRegistration />} />
                <Route path="/compte/mot-de-passe" element={<ProtectedRoute allowedRoles={["manager", "manager_section", "secretaire", "financier", "scientifique", "president"]}><ChangePassword /></ProtectedRoute>} />
                {/* Photo par téléphone : page publique, jeton à usage unique */}
                <Route path="/scan/:token" element={<ScanPhoto />} />

                {/* Enquête prévention substances psychoactives (12 ans et +) */}
                <Route path="/enquete" element={<EnqueteSubstances />} />

                {/* Espace Accueil Visiteurs (lien dédié) */}
                <Route path="/visiteurs" element={<VisiteursLayout />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<VisiteursDashboard />} />
                  <Route path="nouveau" element={<VisiteurForm />} />
                  <Route path="liste" element={<VisiteursList />} />
                </Route>

                {/* President de Section Routes (Public - Lien unique) */}
                <Route path="/president/:lienUnique" element={<PresidentLayout />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<SectionDashboard />} />
                  <Route path="inscription" element={<PresidentRegistration />} />
                  <Route path="inscriptions" element={<SectionRegistrations />} />
                  <Route path="inscriptions/:inscriptionId/modifier" element={<PresidentRegistration />} />
                  <Route path="paiements" element={<PresidentPayments />} />
                </Route>

                {/* Admin President Dashboard */}
                <Route path="/admin/President" element={<ProtectedRoute allowedRoles={["president"]}><PresidentDashboard /></ProtectedRoute>} />
                <Route path="/admin/President/inscription/:id" element={<ProtectedRoute allowedRoles={["president"]}><RegistrationDetail /></ProtectedRoute>} />
                <Route path="/admin/President/inscriptions" element={<ProtectedRoute allowedRoles={["president"]}><AllRegistrations /></ProtectedRoute>} />

                {/* Admin Routes (Cellule Secrétariat) */}
                <Route path="/admin" element={
                  <ProtectedRoute allowedRoles={["secretaire"]}>
                    <AdminLayout />
                  </ProtectedRoute>
                }>
                  <Route index element={<Navigate to="/admin/dashboard" replace />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="inscriptions" element={<RegistrationManagement />} />
                  <Route path="pepinieres" element={<PepiniereList />} />
                  <Route path="inscription-presentielle" element={<InPersonRegistration />} />
                            <Route path="corbeille" element={<Corbeille />} />
                  <Route path="badges" element={<BadgeManagement />} />
                  <Route path="certificats" element={<CertificateManagement />} />
                  <Route path="bulletins" element={<GestionBulletins />} />
                  <Route path="exports" element={<Exports />} />
                  <Route path="config-dortoirs" element={<ConfigDortoirs />} />
                </Route>

                {/* Finance Routes (Cellule Financier) */}
                <Route path="/finance" element={
                  <ProtectedRoute allowedRoles={["financier"]}>
                    <FinanceLayout />
                  </ProtectedRoute>
                }>
                  <Route index element={<Navigate to="/finance/dashboard" replace />} />
                  <Route path="dashboard" element={<FinanceDashboard />} />
                  <Route path="caisse" element={<Caisse />} />
                  <Route path="stats" element={<FinanceStats />} />
                  <Route path="validation" element={<PaymentValidation />} />
                  <Route path="liste" element={<PaymentList />} />
                  <Route path="synthese" element={<PaymentSummary />} />
                  <Route path="preinscription" element={<Preinscription />} />
                </Route>

                {/* Scientifique Routes (Cellule Scientifique) */}
                <Route path="/scientifique" element={
                  <ProtectedRoute allowedRoles={["scientifique"]}>
                    <ScientifiqueLayout />
                  </ProtectedRoute>
                }>
                  <Route index element={<Navigate to="/scientifique/dashboard" replace />} />
                  <Route path="dashboard" element={<ScientifiqueDashboard />} />
                  <Route path="dossiers-sections" element={<DossiersSections />} />
                  <Route path="test-entree" element={<TestEntree />} />
                  <Route path="notes" element={<GestionNotes />} />
                  <Route path="classes" element={<ListeClasses />} />
                  <Route path="bulletins" element={<GestionBulletins />} />
                  <Route path="badges" element={<BadgeManagement />} />
                  <Route path="config" element={<ConfigClasses />} />
                </Route>

                {/* Manager Routes */}
                <Route path="/manager" element={
                  <ProtectedRoute allowedRoles={["manager", "manager_section"]}>
                    <ManagerLayout />
                  </ProtectedRoute>
                }>
                  <Route index element={<Navigate to="/manager/dashboard" replace />} />
                  <Route path="dashboard" element={<ManagerDashboard />} />
                  <Route path="inscrits/guichet" element={<ManagerRegistrations />} />
                  <Route path="inscrits/president/:id" element={<ManagerRegistrations />} />
                  <Route path="presidents" element={<PresidentsManagement />} />
                  <Route path="comptes" element={<ProtectedRoute allowedRoles={["manager"]}><BureauAccounts /></ProtectedRoute>} />
                  <Route path="presidents/:id" element={<PresidentDetails />} />
                </Route>

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </DataProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
