import {
  Bell,
  CheckCheck,
  Download,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { ExamRunner } from './components/ExamRunner';
import { HostPanel } from './components/HostPanel';
import { PremiumPayment } from './components/PremiumPayment';
import { ScoreReport } from './components/ScoreReport';
import { StudentDashboard } from './components/StudentDashboard';
import {
  fetchAllAttempts,
  fetchAllExams,
  fetchAllStudents,
  fetchHostSettings,
  fetchLatestHostRelease,
  fetchLatestRelease,
  fetchMyAccessibleExamIds,
  getAppVersion,
  getHostSettings,
  getSessionUser,
  isCloudModeEnabled,
  isHostDevice,
  isOnline,
  logoutStudent,
  restoreSession,
  setHostDevice,
  subscribeToContentChanges,
  type AppRelease,
} from './services/dataService';
import {
  downloadApk,
  formatBytes,
  installApk,
  isNativeAndroid,
  isUnknownSourcesError,
  type DownloadProgress,
} from './services/apkInstaller';
import {
  chatGroupInfo,
  isChatGroupKey,
  loadChatMessages,
  subscribeChatMessages,
  visibleChatGroups,
} from './services/chatService';
import { recordChatMessages } from './services/chatUnread';
import {
  clearHostEvents,
  getHostEvents,
  getUnreadCount,
  markAllHostEventsRead,
  pushChatNotification,
  requestNotificationPermission,
  startHostMonitoring,
  subscribeHostEvents,
} from './services/notifications';
import {
  startPresence,
  stopPresence,
} from './services/presenceService';
import type { Exam, ExamAttempt, HostSettings, StudentProfile } from './types/exam';
import {
  applyWeightedScoring,
  applyWeightedScoringToAttempts,
} from './utils/scoring';

type ActiveScreen =
  | { name: 'auth' }
  | { name: 'student_dashboard' }
  | { name: 'exam_running'; exam: Exam }
  | { name: 'payment'; exam: Exam }
  | { name: 'marksheet'; attempt: ExamAttempt; returnTo: 'student_dashboard' | 'host_panel' }
  | { name: 'host_panel' };

function isStaff(role?: string) {
  return role === 'host' || role === 'admin';
}

export function App() {
  const [hostSettings, setHostSettings] = useState<HostSettings>(() => getHostSettings());
  const [currentUser, setCurrentUser] = useState<StudentProfile | null>(() => getSessionUser());
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [online, setOnline] = useState(() => isOnline());
  const [hostDevice, setHostDeviceState] = useState(() => isHostDevice());
  const [showNotifications, setShowNotifications] = useState(false);
  const [toast, setToast] = useState('');
  const [accessibleExamIds, setAccessibleExamIds] = useState<string[]>([]);
  const [latestRelease, setLatestRelease] = useState<AppRelease | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [updateStage, setUpdateStage] = useState<
    'idle' | 'downloading' | 'installing' | 'permission' | 'error'
  >('idle');
  const [updateProgress, setUpdateProgress] = useState<DownloadProgress | null>(null);
  const [updateError, setUpdateError] = useState('');
  const [downloadedApkPath, setDownloadedApkPath] = useState<string | null>(null);

  const events = useSyncExternalStore(subscribeHostEvents, getHostEvents);
  const unread = getUnreadCount();
  const appVersion = getAppVersion();
  const appMode = (import.meta.env.VITE_APP_MODE ?? 'student').trim();
  const isHostApp = appMode === 'host';

  const [screen, setScreen] = useState<ActiveScreen>(() =>
    getSessionUser() ? { name: 'student_dashboard' } : { name: 'auth' }
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 4500);
  }, []);

  const checkForUpdate = useCallback(async () => {
    // Only native Android checks for APK updates; the website must not show the update popup.
    if (!isNativeAndroid()) return;
    const rel = await (isHostApp ? fetchLatestHostRelease() : fetchLatestRelease()).catch(
      () => null
    );
    if (rel && rel.versionCode > appVersion.code) {
      setLatestRelease(rel);
    } else if (rel) {
      setLatestRelease(null);
    }
  }, [appVersion.code, isHostApp]);

  const refreshData = useCallback(async (userOverride?: StudentProfile | null) => {
    const user = userOverride ?? currentUser;
    if (!isOnline()) {
      setOnline(false);
      setLoading(false);
      setSyncError('Internet connection is required.');
      return;
    }
    if (!isCloudModeEnabled()) {
      setLoading(false);
      setSyncError('Cloud is not configured.');
      return;
    }
    try {
      const [settings, examList, attemptList] = await Promise.all([
        fetchHostSettings(),
        fetchAllExams(),
        fetchAllAttempts(),
      ]);
      setHostSettings(settings);
      setExams(examList);
      setAttempts(applyWeightedScoringToAttempts(attemptList, examList));
      const accessIds = await fetchMyAccessibleExamIds().catch(() => []);
      setAccessibleExamIds(accessIds);

      if (user && isStaff(user.role)) {
        const stuList = await fetchAllStudents().catch(() => []);
        setStudents(stuList);
      } else {
        // students only see themselves
        setStudents(user ? [user] : []);
      }
      setSyncError('');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
      setOnline(isOnline());
    }
  }, [currentUser]);

  // Boot: restore session
  useEffect(() => {
    (async () => {
      setLoading(true);
      const restored = await restoreSession().catch(() => null);
      if (restored) {
        setCurrentUser(restored);
        const hostApp = (import.meta.env.VITE_APP_MODE ?? 'student').trim() === 'host';
        if (hostApp) {
          if (restored.role === 'host' || restored.role === 'admin') {
            enableHostDevice();
            setScreen({ name: 'host_panel' });
          } else {
            await logoutStudent().catch(() => {});
            setCurrentUser(null);
            setScreen({ name: 'auth' });
          }
        } else {
          if (restored.role === 'host' || restored.role === 'admin') enableHostDevice();
          setScreen({ name: 'student_dashboard' });
        }
        await refreshData(restored);
      } else {
        setCurrentUser(null);
        setScreen({ name: 'auth' });
        setLoading(false);
      }
      void checkForUpdate();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online/offline gate
  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void refreshData();
      void checkForUpdate();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshData, checkForUpdate]);

  // Presence: mark current user as active (green dot) for host view.
  useEffect(() => {
    if (!currentUser?.id) {
      void stopPresence();
      return;
    }
    void startPresence({
      id: currentUser.id,
      role: currentUser.role,
      name: currentUser.fullName,
    });
    return () => {
      void stopPresence();
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.fullName]);

  // Level group chat notifications (N5 + N4, messages sent by other members)
  useEffect(() => {
    const myId = currentUser?.id;
    if (!myId || !currentUser) return;

    const groups = visibleChatGroups(currentUser);
    let active = true;
    const unsubscribes: (() => void)[] = [];
    const timers: number[] = [];

    const announce = (group = 'n5', message: { senderName: string; body: string }) => {
      const info = chatGroupInfo(isChatGroupKey(group) ? group : 'n5');
      const preview = message.body.trim().replace(/\s+/g, ' ').slice(0, 90);
      showToast(`${info.label} • ${message.senderName || 'Member'}: ${preview || 'New message'}`);
    };

    (async () => {
      void requestNotificationPermission();

      for (const group of groups) {
        const result = await loadChatMessages(group.key).catch(() => ({
          messages: [],
          persistent: false,
        }));
        if (!active) return;

        // Establish the read baseline (or catch up on messages that arrived
        // while this device was away) before wiring live events.
        const caughtUp = recordChatMessages(myId, group.key, result.messages);
        for (const message of caughtUp) {
          announce(group.key, message);
          void pushChatNotification(message);
        }

        const unsubscribe = subscribeChatMessages(
          group.key,
          (message) => {
            if (message.senderId === myId) return;
            const fresh = recordChatMessages(myId, group.key, [message]);
            if (!fresh.length) return;
            announce(group.key, message);
            void pushChatNotification(message);
          },
          { persistent: result.persistent }
        );
        unsubscribes.push(unsubscribe);

        // Realtime is the fast path; polling keeps notifications working when
        // the websocket drops or the app was briefly in the background.
        if (result.persistent) {
          timers.push(
            window.setInterval(async () => {
              const latest = await loadChatMessages(group.key).catch(() => null);
              if (!active || !latest) return;
              const fresh = recordChatMessages(myId, group.key, latest.messages);
              for (const message of fresh) {
                announce(group.key, message);
                void pushChatNotification(message);
              }
            }, 12000)
          );
        }
      }
    })();

    return () => {
      active = false;
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      timers.forEach((timer) => window.clearInterval(timer));
    };
  }, [currentUser?.id, showToast]);

  // Realtime content updates
  useEffect(() => {
    if (!isCloudModeEnabled() || !online) return;
    return subscribeToContentChanges(() => {
      void refreshData();
      void checkForUpdate();
      showToast('New update received from host.');
    });
  }, [refreshData, checkForUpdate, showToast, online, hostSettings.supabaseUrl]);

  // Host monitoring
  useEffect(() => {
    if (!hostDevice || !isStaff(currentUser?.role)) return;
    const cleanup = startHostMonitoring(() => {
      void refreshData();
    });
    return cleanup;
  }, [hostDevice, currentUser?.role, refreshData, hostSettings.supabaseUrl]);

  const enableHostDevice = useCallback(() => {
    setHostDevice(true);
    setHostDeviceState(true);
    void requestNotificationPermission();
  }, []);

  const handleLogout = async () => {
    await logoutStudent().catch(() => {});
    setCurrentUser(null);
    setStudents([]);
    setExams([]);
    setAttempts([]);
    setScreen({ name: 'auth' });
  };

  const cloudEnabled = isCloudModeEnabled();
  const mustUpdate = latestRelease?.forceUpdate && latestRelease.versionCode > appVersion.code;
  const showUpdate =
    isNativeAndroid() &&
    !!latestRelease &&
    latestRelease.versionCode > appVersion.code &&
    (!dismissedUpdate || mustUpdate);

  const installDownloadedApk = async (path: string) => {
    setUpdateError('');
    setUpdateStage('installing');
    try {
      await installApk(path);
    } catch (err) {
      if (isUnknownSourcesError(err)) {
        setUpdateStage('permission');
        return;
      }
      setUpdateStage('error');
      setUpdateError(err instanceof Error ? err.message : 'Install failed.');
    }
  };

  const startUpdate = async () => {
    if (!latestRelease?.apkUrl) {
      showToast('Update download link is missing.');
      return;
    }
    if (!isNativeAndroid()) {
      window.open(latestRelease.apkUrl, '_blank');
      return;
    }
    setUpdateError('');
    setUpdateProgress({ percent: 0, downloaded: 0, total: 0 });
    setUpdateStage('downloading');
    try {
      const path = await downloadApk(latestRelease.apkUrl, (progress) =>
        setUpdateProgress({ ...progress })
      );
      setDownloadedApkPath(path);
      await installDownloadedApk(path);
    } catch (err) {
      if (isUnknownSourcesError(err)) {
        setUpdateStage('permission');
        return;
      }
      setUpdateStage('error');
      setUpdateError(err instanceof Error ? err.message : 'Update download failed.');
    }
  };

  // Hard offline gate
  if (!online) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50">
            <WifiOff className="h-7 w-7 text-amber-600" />
          </div>
          <h1 className="text-lg font-extrabold">Internet Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            Nihongo Mock Test needs Wi-Fi or mobile data to work. Please turn on internet and try again.
          </p>
          <button
            type="button"
            onClick={() => { setOnline(isOnline()); void refreshData(); void checkForUpdate(); }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" /> Try Again
          </button>
        </div>
      </div>
    );
  }

  // Hard cloud gate
  if (!cloudEnabled) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-extrabold">Cloud Not Configured</h1>
          <p className="mt-2 text-sm text-slate-600">
            This app needs a Supabase cloud connection. Please contact the host.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pt-safe pb-safe text-slate-900">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Nihongo Mock Test logo" className="h-9 w-9 rounded-full object-cover shadow-sm" />
            <div>
              <div className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">{isHostApp ? 'Nihongo Host Panel' : 'Nihongo Mock Test'}</div>
              <div className="text-[10px] font-medium text-slate-500">{isHostApp ? 'Admin • Results • Updates' : 'NAT-TEST & JLPT Exam System'}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {currentUser && isStaff(currentUser.role) && screen.name !== 'host_panel' && (
              <button
                type="button"
                onClick={() => { enableHostDevice(); setScreen({ name: 'host_panel' }); }}
                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Host
              </button>
            )}
            {hostDevice && isStaff(currentUser?.role) && (
              <button
                type="button"
                onClick={() => setShowNotifications(true)}
                className="relative rounded-full border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                title="Host notifications"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
            )}
            {currentUser && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
              >
                <LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-5">
        {syncError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            <WifiOff className="h-4 w-4 shrink-0" />
            {syncError}
            <button type="button" onClick={() => void refreshData()} className="ml-auto font-bold underline">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <div className="text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-red-600 border-t-transparent" />
              <p className="mt-2 text-xs font-semibold text-slate-500">Loading...</p>
            </div>
          </div>
        ) : screen.name === 'auth' ? (
          <AuthScreen
            hostPin={hostSettings.hostPin}
            onAuthenticated={async (stu) => {
              setCurrentUser(stu);
              if (isStaff(stu.role)) enableHostDevice();
              await refreshData(stu);
              const hostApp = (import.meta.env.VITE_APP_MODE ?? 'student').trim() === 'host';
              if (hostApp) {
                setScreen({ name: 'host_panel' });
                return;
              }
              setScreen(isStaff(stu.role) ? { name: 'host_panel' } : { name: 'student_dashboard' });
            }}
            onEnterHost={() => {
              // legacy entry point; real host access is role-based
              if (currentUser && isStaff(currentUser.role)) {
                enableHostDevice();
                setScreen({ name: 'host_panel' });
              } else {
                showToast('Host access requires a host/admin account. Sign in with your host email.');
              }
            }}
            onCloudConnected={() => { setHostSettings(getHostSettings()); void refreshData(); }}
          />
        ) : screen.name === 'student_dashboard' && currentUser ? (
          <StudentDashboard
            student={currentUser}
            exams={exams}
            accessibleExamIds={accessibleExamIds}
            attempts={attempts}
            online={online}
            pendingCount={0}
            onSyncNow={async () => { await refreshData(); }}
            onStartExam={(exam) => {
              const needsPayment =
                exam.accessType === 'premium' &&
                !isStaff(currentUser?.role) &&
                !accessibleExamIds.includes(exam.id);
              if (needsPayment) {
                setScreen({ name: 'payment', exam });
              } else {
                setScreen({ name: 'exam_running', exam });
              }
            }}
            onViewMarksheet={(attempt) =>
              setScreen({ name: 'marksheet', attempt, returnTo: 'student_dashboard' })
            }
            onStudentUpdate={(updated) => { setCurrentUser(updated); void refreshData(); }}
            onRefresh={() => refreshData()}
            onLogout={() => void handleLogout()}
            onOpenHostPrompt={() => {
              if (isStaff(currentUser.role)) { enableHostDevice(); setScreen({ name: 'host_panel' }); }
              else showToast('This account is not a host/admin.');
            }}
          />
        ) : screen.name === 'payment' && currentUser ? (
          <PremiumPayment
            exam={screen.exam}
            paymentBkashNumber={hostSettings.paymentBkashNumber}
            paymentNagadNumber={hostSettings.paymentNagadNumber}
            paymentInstructions={hostSettings.paymentInstructions}
            onCancel={() => setScreen({ name: 'student_dashboard' })}
            onUnlocked={(exam) => {
              void refreshData();
              setScreen({ name: 'exam_running', exam });
            }}
          />
        ) : screen.name === 'exam_running' && currentUser ? (
          <ExamRunner
            exam={screen.exam}
            student={currentUser}
            onComplete={async (attempt) => {
              await refreshData();
              setScreen({
                name: 'marksheet',
                attempt: applyWeightedScoring(attempt, screen.exam),
                returnTo: 'student_dashboard',
              });
            }}
            onCancel={() => setScreen({ name: 'student_dashboard' })}
          />
        ) : screen.name === 'marksheet' ? (
          <ScoreReport
            attempt={screen.attempt}
            hostSettings={hostSettings}
            onClose={() =>
              setScreen(
                screen.returnTo === 'host_panel'
                  ? { name: 'host_panel' }
                  : currentUser
                    ? { name: 'student_dashboard' }
                    : { name: 'auth' }
              )
            }
          />
        ) : screen.name === 'host_panel' && currentUser && isStaff(currentUser.role) ? (
          <HostPanel
            me={currentUser}
            students={students}
            exams={exams}
            attempts={attempts}
            hostSettings={hostSettings}
            online={online}
            pendingCount={0}
            hostDevice={hostDevice}
            onHostDeviceChange={(v) => { setHostDevice(v); setHostDeviceState(v); if (v) void requestNotificationPermission(); }}
            onSyncNow={async () => { await refreshData(); }}
            onRefresh={() => refreshData()}
            onSettingsChange={(next) => { setHostSettings(next); void refreshData(); }}
            onViewMarksheet={(attempt) => setScreen({ name: 'marksheet', attempt, returnTo: 'host_panel' })}
            onExitHost={() => { if (isHostApp) { void handleLogout(); } else { setScreen({ name: 'student_dashboard' }); } }}
          />
        ) : (
          <AuthScreen
            hostPin={hostSettings.hostPin}
            onAuthenticated={async (stu) => {
              setCurrentUser(stu);
              if (isStaff(stu.role)) enableHostDevice();
              await refreshData(stu);
              const hostApp = (import.meta.env.VITE_APP_MODE ?? 'student').trim() === 'host';
              if (hostApp) {
                setScreen({ name: 'host_panel' });
                return;
              }
              setScreen(isStaff(stu.role) ? { name: 'host_panel' } : { name: 'student_dashboard' });
            }}
            onEnterHost={() => showToast('Host access requires a host/admin account.')}
            onCloudConnected={() => { setHostSettings(getHostSettings()); void refreshData(); }}
          />
        )}
      </main>

      {/* Update modal */}
      {showUpdate && latestRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Download className="h-5 w-5 text-red-600" />
              Update Available
            </div>
            <p className="mt-2 text-sm text-slate-600">
              A new version ({latestRelease.versionName}) is available. Your version: {appVersion.name}.
            </p>
            {latestRelease.releaseNotes && (
              <div className="mt-3 max-h-32 overflow-y-auto rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                {latestRelease.releaseNotes}
              </div>
            )}

            {updateStage === 'downloading' && (
              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Downloading update…</span>
                  <span>
                    {updateProgress && updateProgress.percent >= 0
                      ? `${updateProgress.percent}%`
                      : 'Starting…'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-red-600 transition-all duration-200"
                    style={{
                      width:
                        updateProgress && updateProgress.percent >= 0
                          ? `${Math.max(3, updateProgress.percent)}%`
                          : '35%',
                    }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {updateProgress
                    ? `${formatBytes(updateProgress.downloaded)} / ${formatBytes(updateProgress.total)}`
                    : 'Connecting…'}
                </div>
              </div>
            )}

            {updateStage === 'installing' && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <div className="font-bold">Opening installer…</div>
                <div className="mt-1">
                  Complete the installation on the next screen, then open the app again.
                </div>
              </div>
            )}

            {updateStage === 'permission' && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <div className="font-bold">Allow app installs</div>
                <div className="mt-1">
                  In the settings screen that opened, enable <b>Install unknown apps</b> for this
                  app, then come back and tap <b>Install Now</b>.
                </div>
              </div>
            )}

            {updateStage === 'error' && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {updateError || 'Update failed. Please try again.'}
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              {updateStage === 'idle' && !mustUpdate && (
                <button
                  type="button"
                  onClick={() => setDismissedUpdate(true)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
                >
                  Later
                </button>
              )}

              {updateStage === 'idle' && (
                <button
                  type="button"
                  onClick={() => void startUpdate()}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Update Now
                </button>
              )}

              {updateStage === 'permission' && (
                <button
                  type="button"
                  onClick={() => {
                    if (downloadedApkPath) void installDownloadedApk(downloadedApkPath);
                  }}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Install Now
                </button>
              )}

              {updateStage === 'error' && (
                <button
                  type="button"
                  onClick={() => void startUpdate()}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Retry
                </button>
              )}
            </div>
            {mustUpdate && updateStage === 'idle' && (
              <p className="mt-2 text-[11px] text-red-600 font-medium">
                This update is required to continue.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Notifications drawer (host) */}
      {showNotifications && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setShowNotifications(false)}>
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900">Host Notifications</h3>
                {unread > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">{unread} new</span>}
              </div>
              <button type="button" onClick={() => setShowNotifications(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2">
              <button type="button" onClick={markAllHostEventsRead} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
              <button type="button" onClick={clearHostEvents} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {events.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No notifications yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {events.map((event) => (
                    <div key={event.id} className={`px-4 py-3 ${event.read ? 'bg-white' : 'bg-red-50/40'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900">{event.title}</div>
                        <div className="shrink-0 text-[10px] text-slate-400">{new Date(event.createdAt).toLocaleString()}</div>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{event.body}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-0 bottom-5 z-50 mx-auto w-fit max-w-[90%] rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
