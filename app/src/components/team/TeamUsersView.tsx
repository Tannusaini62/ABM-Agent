import { LoginAccountsPanel } from './LoginAccountsPanel';
import React, { useState } from 'react';
import { Users, UserPlus, Shield, Mail, CheckCircle, Clock, Trash2, Edit3, X, Sparkles, Activity, Loader2 } from 'lucide-react';
import { User, ActivityLogEntry } from '../../types/user';
import { apiClient } from '../../services/apiClient';

interface TeamUsersViewProps {
  users: User[];
  activityLogs: ActivityLogEntry[];
  currentUser: User;
  onAddUser: (user: { name: string; email: string; role: User['role'] }) => void;
  onDeleteUser: (id: string) => void;
  onSwitchUser: (user: User) => void;
  onShowSuccess: (title: string, message?: string) => void;
}

export const TeamUsersView: React.FC<TeamUsersViewProps> = ({
  users,
  activityLogs,
  currentUser,
  onAddUser,
  onDeleteUser,
  onSwitchUser,
  onShowSuccess,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<User['role']>('Growth Strategist');
  const [activeTab, setActiveTab] = useState<'users' | 'activity'>('users');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; otp_code: string; message: string }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), name: name.trim() }),
      });

      onAddUser({ name: name.trim(), email: email.trim(), role });
      setName('');
      setEmail('');
      setIsAddModalOpen(false);
      const otpInfo = res?.otp_code ? ` (Dispatched OTP Code: ${res.otp_code})` : '';
      onShowSuccess('Team Member Invited & OTP Sent', `User "${name}" invited successfully. Verification email dispatched${otpInfo}.`);
    } catch (err: any) {
      console.warn('API send-otp error, adding user locally:', err);
      onAddUser({ name: name.trim(), email: email.trim(), role });
      setName('');
      setEmail('');
      setIsAddModalOpen(false);
      onShowSuccess('Team Member Added', `User "${name}" added to team directory.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Only the real login accounts (stored in MySQL). The old demo "Team Directory" is gone,
  // so removed users never come back.
  if (true as boolean) return (<div className="space-y-6 max-w-7xl mx-auto pb-12"><LoginAccountsPanel /></div>);
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <LoginAccountsPanel />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">Team & User Profiles</h2>
            <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
              Role-Based Access Control
            </span>
          </div>
          <p className="text-xs text-[#5E5870]">
            Manage authorized users, assign ABM agent roles, and track audit activity logs per user profile.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-[#FAF8FC] p-1 rounded-xl border border-[#ECE4F3]">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'users' ? 'bg-[#530093] text-white shadow-xs' : 'text-[#5E5870] hover:text-[#1C1726]'
              }`}
            >
              Team Directory ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'activity' ? 'bg-[#530093] text-white shadow-xs' : 'text-[#5E5870] hover:text-[#1C1726]'
              }`}
            >
              Activity Logs ({activityLogs.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {users.map((user) => {
            const isCurrent = currentUser.id === user.id;
            return (
              <div
                key={user.id}
                className={`p-5 rounded-2xl border bg-white shadow-xs flex flex-col justify-between gap-4 transition-all ${
                  isCurrent ? 'border-[#530093] ring-2 ring-[#530093]/10' : 'border-[#ECE4F3] hover:border-[#530093]/30'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-sm shrink-0">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#1C1726] text-sm">{user.name}</span>
                          {isCurrent && (
                            <span className="text-[9px] font-mono font-bold uppercase bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">
                              Active Session
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[#5E5870] flex items-center gap-1 mt-0.5 font-mono">
                          <Mail className="w-3 h-3" />
                          {user.email}
                        </span>
                      </div>
                    </div>

                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onDeleteUser(user.id)}
                        className="p-1.5 rounded-lg text-[#5E5870] hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Remove user"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#ECE4F3] text-xs">
                    <span className="text-[#5E5870]">Role:</span>
                    <span className="font-semibold text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded">
                      {user.role}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5E5870]">Status:</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      {user.status}
                    </span>
                  </div>
                </div>

                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchUser(user);
                      onShowSuccess('Switched User Profile', `Now active as ${user.name} (${user.role}).`);
                    }}
                    className="w-full py-2 text-xs font-semibold text-[#530093] bg-[#530093]/10 hover:bg-[#530093] hover:text-white rounded-xl transition-colors border border-[#530093]/20"
                  >
                    Switch to Profile
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#ECE4F3] overflow-hidden shadow-xs">
          <div className="p-4 bg-[#FAF8FC] border-b border-[#ECE4F3] flex items-center justify-between">
            <span className="text-xs font-bold text-[#1C1726]">User Activity Logs & Audit Trail</span>
            <span className="text-xs text-[#5E5870] font-mono">{activityLogs.length} events recorded</span>
          </div>

          <div className="divide-y divide-[#ECE4F3] max-h-[600px] overflow-y-auto">
            {activityLogs.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#5E5870]">
                No activity logs recorded yet.
              </div>
            ) : (
              activityLogs.map((log) => (
                <div key={log.id} className="p-4 hover:bg-[#FAF8FC]/50 flex items-start justify-between gap-4 text-xs transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#530093]/10 text-[#530093] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                      {log.userName.charAt(0).toUpperCase()}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1C1726]">{log.userName}</span>
                        <span className="text-[10px] text-[#5E5870] font-mono">({log.userEmail})</span>
                        <span className="text-[9px] font-semibold text-[#530093] bg-[#530093]/10 px-1.5 py-0.5 rounded">
                          {log.role}
                        </span>
                      </div>
                      <p className="font-medium text-[#1C1726]">{log.action}</p>
                      <p className="text-[#5E5870] text-[11px]">{log.details}</p>
                    </div>
                  </div>

                  <span className="text-[11px] text-[#5E5870] font-mono shrink-0">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#ECE4F3] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#ECE4F3]">
              <h3 className="text-sm font-bold text-[#1C1726]">Add New Team User</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded text-[#5E5870] hover:text-[#1C1726]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  required
                  className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya.sharma@mfilterit.com"
                  required
                  className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1726] mb-1">ABM Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as User['role'])}
                  className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] focus:border-[#530093] focus:outline-none bg-white"
                >
                  <option value="Admin">Admin</option>
                  <option value="Growth Strategist">Growth Strategist</option>
                  <option value="Research Agent">Research Agent</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>

              <div className="pt-3 border-t border-[#ECE4F3] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#1C1726] bg-white border border-[#ECE4F3] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending OTP Email...</span>
                    </>
                  ) : (
                    <span>Save & Invite User</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
