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
  const [lastInvited, setLastInvited] = useState<{ email: string; role: 'viewer' | 'editor' } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const buildInviteMessage = (targetEmail: string, targetRole: 'viewer' | 'editor') => {
    const appUrl = window.location.origin;
    if (language === 'zh') {
      const roleText = targetRole === 'editor' ? '共同編輯（可幫手記錄戰報及上載比賽相）' : '唯讀瀏覽（可隨時睇戰報、比賽相簿及數據成長）';
      return `⚽ 邀請你加入 ProFootball Match Diary 家庭共享！\n\n我已經為你嘅帳戶（${targetEmail}）開通咗「${roleText}」權限。\n\n點按下面連結打開 App，再用你嘅 Google 帳戶（${targetEmail}）登入，就可以即時同步睇到最新比賽紀錄同相簿：\n${appUrl}`;
    }
    const roleText = targetRole === 'editor' ? 'Editor (can add matches & photos)' : 'Viewer (read-only access to matches, photos & stats)';
    return `⚽ You're invited to ProFootball Match Diary Family Sharing!\n\nI've granted ${roleText} access to ${targetEmail}.\n\nOpen the link below and sign in with your Google account (${targetEmail}) to view our match diary & photo album:\n${appUrl}`;
  };

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const openWhatsAppInvite = (targetEmail: string, targetRole: 'viewer' | 'editor') => {
    const text = buildInviteMessage(targetEmail, targetRole);
    // api.whatsapp.com opens the native WhatsApp app directly on mobile
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const openEmailInvite = (targetEmail: string, targetRole: 'viewer' | 'editor') => {
    const subject =
      language === 'zh'
        ? '⚽ 邀請你加入 ProFootball Match Diary 家庭共享'
        : '⚽ Invitation to ProFootball Match Diary Family Sharing';
    const body = buildInviteMessage(targetEmail, targetRole);
    if (isMobile) {
      window.location.href = `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    } else {
      // Desktop browsers often have no default OS mail app configured — open Gmail web compose directly!
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(targetEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const nativeShareInvite = async (targetEmail: string, targetRole: 'viewer' | 'editor') => {
    const text = buildInviteMessage(targetEmail, targetRole);
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ProFootball Match Diary',
          text,
        });
        return;
      } catch { /* user cancelled */ }
    }
    copyInviteLink(targetEmail, targetRole);
  };

  const copyInviteLink = async (targetEmail: string, targetRole: 'viewer' | 'editor') => {
    try {
      await navigator.clipboard.writeText(buildInviteMessage(targetEmail, targetRole));
      setCopiedEmail(targetEmail);
      setTimeout(() => setCopiedEmail(null), 2000);
    } catch { /* ignore */ }
  };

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
    const invitedEmail = email.trim().toLowerCase();
    setEmail('');
    setLastInvited({ email: invitedEmail, role });
    setMsg({
      type: 'ok',
      text:
        language === 'zh'
          ? '已開通權限！可以揀用 WhatsApp 或電郵直接發送邀請連結俾對方：'
          : 'Access granted! Send the invite link via WhatsApp or Email below:',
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
              className={`text-xs font-bold p-3 rounded-xl border space-y-2.5 ${
                msg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <div>{msg.text}</div>
              {msg.type === 'ok' && lastInvited && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openWhatsAppInvite(lastInvited.email, lastInvited.role)}
                      className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-sm"
                    >
                      <i className="fab fa-whatsapp text-sm" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => openEmailInvite(lastInvited.email, lastInvited.role)}
                      className="py-2 px-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-sm"
                    >
                      <i className="fas fa-envelope text-xs" />
                      {language === 'zh' ? 'Gmail 邀請' : 'Gmail'}
                    </button>
                    <button
                      type="button"
                      onClick={() => nativeShareInvite(lastInvited.email, lastInvited.role)}
                      className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-sm"
                    >
                      <i className={`fas ${copiedEmail === lastInvited.email ? 'fa-check text-emerald-400' : 'fa-copy'} text-xs`} />
                      {copiedEmail === lastInvited.email
                        ? (language === 'zh' ? '已複製' : 'Copied')
                        : (language === 'zh' ? '複製訊息' : 'Copy')}
                    </button>
                  </div>
                  <p className="text-[10px] text-emerald-700/80 font-medium leading-snug">
                    {language === 'zh'
                      ? '💡 電腦版會打開網頁版 Gmail / WhatsApp；喺手機操作會直接跳入 WhatsApp / 郵件 App。亦可以直接按「複製訊息」貼去任何群組。'
                      : '💡 Desktop opens Gmail / WhatsApp Web; mobile opens the native apps directly. Or tap Copy to paste anywhere.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Existing Shared Members */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">
                {language === 'zh' ? `已共享成員 (${shares.length})` : `Shared Members (${shares.length})`}
              </span>
              {shares.length > 0 && (
                <span className="text-[10px] text-slate-400 font-semibold">
                  {language === 'zh' ? '點圖示：WhatsApp / Gmail / 複製' : 'Tap: WA / Gmail / Copy'}
                </span>
              )}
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
                      title="WhatsApp"
                      onClick={() => openWhatsAppInvite(item.member_email, item.role)}
                      className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 flex items-center justify-center text-xs"
                    >
                      <i className="fab fa-whatsapp" />
                    </button>
                    <button
                      type="button"
                      title="Email"
                      onClick={() => openEmailInvite(item.member_email, item.role)}
                      className="w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 flex items-center justify-center text-xs"
                    >
                      <i className="fas fa-envelope" />
                    </button>
                    <button
                      type="button"
                      title={language === 'zh' ? '複製邀請訊息' : 'Copy invite'}
                      onClick={() => copyInviteLink(item.member_email, item.role)}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs"
                    >
                      <i className={`fas ${copiedEmail === item.member_email ? 'fa-check text-emerald-600' : 'fa-copy'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleRole(item)}
                      className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                    >
                      {language === 'zh' ? '切換' : 'Role'}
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
