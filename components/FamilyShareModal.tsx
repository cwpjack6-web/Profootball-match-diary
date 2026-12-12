import React, { useState, useEffect } from 'react';
import { FamilyShare } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  getMyFamilyShares,
  inviteFamilyMember,
  updateFamilyMemberRole,
  removeFamilyMember,
} from '../services/supabase';

interface FamilyShareModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FamilyShareModal: React.FC<FamilyShareModalProps> = ({ isOpen, onClose }) => {
  const { language } = useLanguage();
  const { user } = useAuth();

  const [shares, setShares] = useState<FamilyShare[]>([]);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'viewer' | 'editor'>('viewer');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadShares = async () => {
    if (!user) return;
    setLoading(true);
    const list = await getMyFamilyShares(user.id);
    setShares(list);
    setLoading(false);
  };

  useEffect(() => {
    if (isOpen && user) {
      setMsg(null);
      loadShares();
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !email.trim()) return;
    setSubmitting(true);
    setMsg(null);
    const res = await inviteFamilyMember(user.id, user.email || '', email.trim(), role);
    setSubmitting(false);
    if (res.error) {
      setMsg({ type: 'err', text: res.error });
      return;
    }
    setEmail('');
    setMsg({
      type: 'ok',
      text:
        language === 'zh'
          ? '已新增家庭成員！對方用該 Gmail 登入呢個 App 就會自動睇到你嘅共享紀錄。'
          : 'Member added! When they sign in with this Gmail, they will automatically see your shared records.',
    });
    loadShares();
  };

  const handleToggleRole = async (item: FamilyShare) => {
    const nextRole = item.role === 'viewer' ? 'editor' : 'viewer';
    const res = await updateFamilyMemberRole(item.id, nextRole);
    if (!res.error) {
      setShares((prev) => prev.map((s) => (s.id === item.id ? { ...s, role: nextRole } : s)));
    }
  };

  const handleRemove = async (item: FamilyShare) => {
    if (
      !window.confirm(
        language === 'zh'
          ? `確定移除 ${item.member_email} 嘅共享權限？`
          : `Remove shared access for ${item.member_email}?`
      )
    ) {
      return;
    }
    const res = await removeFamilyMember(item.id);
    if (!res.error) {
      setShares((prev) => prev.filter((s) => s.id !== item.id));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 p-4 text-white flex items-center justify-between flex-none">
          <div>
            <h2 className="text-base font-black flex items-center gap-2 text-amber-300">
              <i className="fas fa-users" />
              {language === 'zh' ? '家庭共享與權限管理' : 'Family Sharing & Permissions'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {language === 'zh'
                ? '邀請太太、長輩或教練用自己 Google 帳戶登入追睇戰報'
                : 'Invite spouse, family, or coach to sign in with their own Google account'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center"
          >
            <i className="fas fa-times" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Invite Form */}
          <form onSubmit={handleInvite} className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
            <div className="text-xs font-black text-slate-700">
              {language === 'zh' ? '➕ 新增家庭成員（輸入對方 Gmail）' : '➕ Add Family Member (Gmail)'}
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="wife@gmail.com"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('viewer')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  role === 'viewer'
                    ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-500'
                }`}
              >
                <div className="text-xs font-black">👀 {language === 'zh' ? '唯讀 (Viewer)' : 'Viewer'}</div>
                <div className="text-[10px] mt-0.5 opacity-80">
                  {language === 'zh' ? '只睇戰報、相簿、數據及下載分享卡' : 'Read matches, photos, stats & share'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setRole('editor')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  role === 'editor'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-500'
                }`}
              >
                <div className="text-xs font-black">✏️ {language === 'zh' ? '可編輯 (Editor)' : 'Editor'}</div>
                <div className="text-[10px] mt-0.5 opacity-80">
                  {language === 'zh' ? '可幫手寫戰報、評語及上載比賽相' : 'Can add/edit matches, notes & photos'}
                </div>
              </button>
            </div>
            <button
              type="submit"
              disabled={submitting || !email.trim()}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-amber-300 font-black text-xs rounded-xl shadow disabled:opacity-40"
            >
              {submitting
                ? (language === 'zh' ? '處理中…' : 'Saving...')
                : (language === 'zh' ? '新增共享權限' : 'Grant Access')}
            </button>
          </form>

          {msg && (
            <div
              className={`text-xs font-bold p-3 rounded-xl border ${
                msg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* Existing Shared Members */}
          <div className="space-y-2">
            <div className="text-xs font-black text-slate-500 uppercase tracking-wider">
              {language === 'zh' ? `已共享成員 (${shares.length})` : `Shared Members (${shares.length})`}
            </div>
            {loading ? (
              <p className="text-xs text-slate-400 text-center py-4">
                <i className="fas fa-spinner fa-spin mr-1.5" />
                {language === 'zh' ? '載入中…' : 'Loading...'}
              </p>
            ) : shares.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                {language === 'zh'
                  ? '尚未邀請任何家庭成員。邀請後對方直接用自己 Gmail 登入即可！'
                  : 'No shared members yet. Invite a Gmail above to share!'}
              </p>
            ) : (
              shares.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-800 truncate">{item.member_email}</div>
                    <span
                      className={`inline-block mt-1 text-[10px] font-black px-2 py-0.5 rounded-full ${
                        item.role === 'editor'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {item.role === 'editor'
                        ? (language === 'zh' ? '✏️ 可編輯 (Editor)' : '✏️ Editor')
                        : (language === 'zh' ? '👀 唯讀 (Viewer)' : '👀 Viewer')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleRole(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                    >
                      {language === 'zh' ? '切換權限' : 'Switch'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(item)}
                      className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center text-xs"
                    >
                      <i className="fas fa-trash-alt" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FamilyShareModal;
