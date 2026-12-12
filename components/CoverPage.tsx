import React, { useState } from 'react';
import { CoverPageProps } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

const CoverPage: React.FC<CoverPageProps> = ({ profiles, onSelectProfile, onAddProfile, onImportData, onDeleteProfile }) => {
  const { t, toggleLanguage, language } = useLanguage();
  const { user, isCloudConfigured, syncing, signIn, signOut, pullFromCloud } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [authError, setAuthError] = useState('');

  const handleGoogleLogin = async () => {
      setAuthError('');
      const res = await signIn();
      if (res.error) setAuthError(res.error);
  };

  const handleDeleteClick = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if (window.confirm(`${t.confirmDeleteProfile}\n\n${t.deleteProfileDesc}`)) {
          onDeleteProfile(id);
      }
  };

  return (
    <div className="bg-slate-900 flex flex-col relative" style={{ height: '100svh' }}>
      {/* Background decoration */}
      <div className="absolute inset-0 opacity-10 pointer-events-none overflow-hidden">
        <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[140%] bg-[radial-gradient(circle,rgba(59,130,246,0.5)_0%,transparent_70%)]"></div>
      </div>

      {/* Cloud Account Pill (Top Left) */}
      <div className="absolute top-4 left-4 z-50 flex items-center gap-2">
        {user ? (
          <div className="flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm">
            {user.user_metadata?.avatar_url ? (
              <img src={user.user_metadata.avatar_url} alt="" className="w-4 h-4 rounded-full" />
            ) : (
              <i className="fas fa-cloud text-emerald-400" />
            )}
            <span className="max-w-[120px] truncate">{user.user_metadata?.full_name || user.email}</span>
            <button
              onClick={() => pullFromCloud()}
              title={language === 'zh' ? '立即同步雲端' : 'Sync Cloud Now'}
              className="text-emerald-300 hover:text-white ml-1"
            >
              <i className={`fas fa-sync-alt text-[10px] ${syncing ? 'fa-spin' : ''}`} />
            </button>
            <button
              onClick={() => signOut()}
              title={language === 'zh' ? '登出' : 'Sign Out'}
              className="text-slate-400 hover:text-rose-300 ml-1"
            >
              <i className="fas fa-sign-out-alt text-[10px]" />
            </button>
          </div>
        ) : isCloudConfigured ? (
          <button
            onClick={handleGoogleLogin}
            className="flex items-center gap-2 bg-white text-slate-800 hover:bg-slate-100 text-xs font-bold px-3.5 py-1.5 rounded-full shadow-md transition-all active:scale-95"
          >
            <i className="fab fa-google text-blue-600" />
            <span>{language === 'zh' ? 'Google 登入同步' : 'Sign in with Google'}</span>
          </button>
        ) : (
          <span className="text-[10px] font-bold text-slate-500 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
            <i className="fas fa-database mr-1" />
            {language === 'zh' ? '本地模式' : 'Local Mode'}
          </span>
        )}
      </div>
      {authError && (
        <div className="absolute top-14 left-4 z-50 bg-rose-500/90 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-lg">
          {authError}
        </div>
      )}

      {/* Language Toggle */}
      <div className="absolute top-4 right-4 z-50">
        <button 
            onClick={toggleLanguage}
            className="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-sm transition-colors border border-white/10 cursor-pointer shadow-md"
        >
            {language === 'zh' ? 'EN' : '中'}
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 z-10 animate-fade-in">
        
        {/* Title */}
        <div className="text-center mb-6 sm:mb-10">
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-blue-600 rounded-3xl flex items-center justify-center mx-auto mb-4 sm:mb-6 shadow-[0_0_40px_rgba(37,99,235,0.4)] rotate-3">
                <i className="fas fa-futbol text-4xl text-white"></i>
            </div>
            <h1 className="text-4xl font-black text-white tracking-tight mb-2">ProFootball Match Diary</h1>
            <p className="text-blue-200 text-sm font-medium uppercase tracking-widest opacity-80">
                {profiles.length > 0 ? (language === 'zh' ? '記錄每一步成長' : 'Record Every Step of Growth') : t.welcomeDesc}
            </p>
        </div>

        {/* --- STATE 1: NO PROFILES (WELCOME SCREEN) --- */}
        {profiles.length === 0 && (
           <div className="w-full max-w-xs space-y-4">
               <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700 shadow-xl text-center mb-6">
                   <p className="text-slate-300 mb-6 font-medium">{t.startJourney}</p>
                   <button 
                       onClick={onAddProfile}
                       className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-900/50 transition-all active:scale-95 flex items-center justify-center gap-2 mb-3"
                   >
                       <i className="fas fa-plus"></i> {t.createProfile}
                   </button>
                   <button 
                       onClick={onImportData}
                       className="w-full bg-transparent border-2 border-slate-600 text-slate-400 hover:text-white hover:border-slate-500 font-bold py-4 rounded-xl transition-all active:scale-95 flex items-center justify-center gap-2"
                   >
                       <i className="fas fa-file-import"></i> {t.restoreBackup}
                   </button>
               </div>
           </div>
        )}

        {/* --- STATE 2: EXISTING PROFILES --- */}
        {profiles.length > 0 && (
            <div className="flex flex-col items-center w-full max-w-md">
                
                <div className="grid grid-cols-2 gap-4 sm:gap-6 w-full mb-4 sm:mb-8">
                    {profiles.map(profile => (
                        <div key={profile.id} className="relative group">
                            
                            {/* Delete Button (Visible only in Edit Mode & only for owned profiles) */}
                            {isEditing && (!profile._accessRole || profile._accessRole === 'owner') && (
                                <button 
                                    onClick={(e) => handleDeleteClick(e, profile.id)}
                                    className="absolute -top-1 -right-1 z-20 w-8 h-8 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-red-600 animate-fade-in"
                                >
                                    <i className="fas fa-times"></i>
                                </button>
                            )}

                            <button
                                onClick={() => !isEditing && onSelectProfile(profile)}
                                className={`w-full flex flex-col items-center ${isEditing ? 'cursor-default' : 'cursor-pointer'}`}
                            >
                                <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-800 border-4 border-slate-700 shadow-xl overflow-hidden mb-2 sm:mb-3 transition-all duration-300 ${!isEditing && 'group-hover:border-blue-500 group-hover:scale-105'}`}>
                                    {profile.avatar ? (
                                        <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-slate-600 group-hover:text-blue-500 transition-colors">
                                            <i className="fas fa-user text-3xl"></i>
                                        </div>
                                    )}
                                </div>
                                <span className={`text-white font-bold text-lg transition-colors ${!isEditing && 'group-hover:text-blue-400'}`}>{profile.name}</span>
                                <span className="text-slate-500 text-xs font-bold">{profile.teams.length} {t.teamsCount}</span>
                                {profile._accessRole && profile._accessRole !== 'owner' && (
                                    <span className={`mt-1 text-[10px] font-black px-2 py-0.5 rounded-full ${
                                        profile._accessRole === 'viewer'
                                          ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                    }`}>
                                        {profile._accessRole === 'viewer'
                                          ? (language === 'zh' ? '👀 唯讀共享' : '👀 Shared (View)')
                                          : (language === 'zh' ? '✏️ 家庭共享' : '✏️ Shared (Edit)')}
                                    </span>
                                )}
                            </button>
                        </div>
                    ))}

                    {/* Add New Profile Button (Hidden in Edit Mode) */}
                    {!isEditing && (
                        <button
                            onClick={onAddProfile}
                            className="group flex flex-col items-center justify-center"
                        >
                            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-800/50 border-4 border-dashed border-slate-700 shadow-xl flex items-center justify-center mb-2 sm:mb-3 group-hover:bg-slate-800 group-hover:border-slate-600 transition-all duration-300">
                                <i className="fas fa-plus text-2xl text-slate-500 group-hover:text-white transition-colors"></i>
                            </div>
                            <span className="text-slate-400 font-bold text-sm group-hover:text-white transition-colors">{t.addNewProfile}</span>
                        </button>
                    )}
                </div>

                {/* Manage Profiles Button */}
                <button 
                    onClick={() => setIsEditing(!isEditing)}
                    className={`text-sm font-bold flex items-center gap-2 px-4 py-2 rounded-full transition-all ${isEditing ? 'bg-slate-700 text-white' : 'text-slate-600 hover:text-slate-400'}`}
                >
                    {isEditing ? (
                        <>
                            <i className="fas fa-check"></i> {t.done}
                        </>
                    ) : (
                        <>
                            <i className="fas fa-cog"></i> {t.manageProfiles}
                        </>
                    )}
                </button>
            </div>
        )}

      </div>
      
      {/* Footer / Import Button for existing users */}
      <div className="px-6 py-2 text-center flex-none">
         {!isEditing && profiles.length > 0 && (
             <button onClick={onImportData} className="text-slate-600 hover:text-slate-400 text-xs font-medium flex items-center justify-center gap-2 mx-auto mb-2">
                 <i className="fas fa-sync-alt"></i> {t.syncData}
             </button>
         )}
         <div className="text-slate-700 text-[10px] font-medium">
            © 2025 ProFootball Match Diary
         </div>
      </div>
    </div>
  );
};

export default CoverPage;