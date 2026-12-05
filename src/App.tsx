import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { GameProvider } from "@/context/GameContext";
import { AuthProvider } from "@/context/AuthContext";
import ProtectedRoute, { StudentRoute } from "@/components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import ClassesPage from "./pages/ClassesPage";
import ClassDetailPage from "./pages/ClassDetailPage";
import ActivityEditorPage from "./pages/ActivityEditorPage";
import { ActivitiesPage, GamificationPage, GradesPage } from "./pages/TeacherHubPages";
import SetupPage from "./pages/SetupPage";
import GamePage from "./pages/GamePage";
import ResultsPage from "./pages/ResultsPage";
import JoinClassPage from "./pages/JoinClassPage";
import StudentAccessPage from "./pages/StudentAccessPage";
import TeamLobbyPage from "./pages/TeamLobbyPage";
import LiveQuizHostPage from "./pages/LiveQuizHostPage";
import StudentQuizPage from "./pages/StudentQuizPage";
import StudentHomePage from "./pages/StudentHomePage";
import StudentActivityPage from "./pages/StudentActivityPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const teacher = (el: JSX.Element) => <ProtectedRoute>{el}</ProtectedRoute>;
const student = (el: JSX.Element) => <StudentRoute>{el}</StudentRoute>;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <GameProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              {/* Login do professor (sem cadastro: quem cadastra é a instituição) */}
              <Route path="/login" element={<LoginPage />} />

              {/* Entrada do aluno pelo QR Code */}
              <Route path="/aluno/login" element={<StudentAccessPage mode="login" />} />
              <Route path="/cadastro" element={<StudentAccessPage mode="signup" />} />
              <Route path="/q/:code" element={<StudentQuizPage />} />
              <Route path="/entrar" element={<JoinClassPage />} />
              <Route path="/entrar/:code" element={<JoinClassPage />} />

              {/* Área do aluno */}
              <Route path="/aluno" element={student(<StudentHomePage />)} />
              <Route path="/aluno/atividades/:activityId" element={student(<StudentActivityPage />)} />

              {/* Área do professor */}
              <Route path="/" element={<Navigate to="/turmas" replace />} />
              <Route path="/turmas" element={teacher(<ClassesPage />)} />
              <Route path="/turmas/:classId" element={teacher(<ClassDetailPage />)} />
              <Route path="/turmas/:classId/atividades/:activityId" element={teacher(<ActivityEditorPage />)} />
              <Route path="/gamificacao" element={teacher(<GamificationPage />)} />
              <Route path="/atividades" element={teacher(<ActivitiesPage />)} />
              <Route path="/notas" element={teacher(<GradesPage />)} />

              {/* Quiz de gamificação (tela de projeção) */}
              <Route path="/setup" element={teacher(<SetupPage />)} />
              <Route path="/jogo/sala/:sessionId" element={teacher(<TeamLobbyPage />)} />
              <Route path="/quiz-ao-vivo/:sessionId" element={teacher(<LiveQuizHostPage />)} />
              <Route path="/game" element={teacher(<GamePage />)} />
              <Route path="/results" element={teacher(<ResultsPage />)} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </GameProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
