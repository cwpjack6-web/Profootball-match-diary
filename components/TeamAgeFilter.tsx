import React, { useMemo } from 'react';
import { Team } from '../types';
import { getTeamAgeGroup, getAvailableAgeGroups } from '../utils/ageGroup';
import { useLanguage } from '../context/LanguageContext';

interface TeamAgeFilterProps {
  teams: Team[];
  selectedAge: string;               // 'all' | 'U7' | 'U8' | ...
  selectedTeamIds: string[];         // empty = all teams in selectedAge
  showArchived?: boolean;
  onSelectAge: (age: string) => void;
  onToggleTeam: (teamId: string) => void;
  onClearTeamsInAge: () => void;
  rightSlot?: React.ReactNode;
}

const TeamAgeFilter: React.FC<TeamAgeFilterProps> = ({
  teams,
  selectedAge,
  selectedTeamIds,
  showArchived = false,
  onSelectAge,
  onToggleTeam,
  onClearTeamsInAge,
  rightSlot,
}) => {
  const { language, t } = useLanguage();

  const visibleTeams = useMemo(
    () => teams.filter((tm) => showArchived || !tm.isArchived),
    [teams, showArchived]
  );

  const ageGroups = useMemo(
    () => getAvailableAgeGroups(teams, showArchived),
    [teams, showArchived]
  );

  const teamsInSelectedAge = useMemo(() => {
    if (selectedAge === 'all') return [];
    return visibleTeams.filter((tm) => getTeamAgeGroup(tm) === selectedAge);
  }, [visibleTeams, selectedAge]);

  const selectedSet = useMemo(() => new Set(selectedTeamIds), [selectedTeamIds]);

  return (
    <div className="space-y-2">
      {/* Layer 1: All Teams + Age Groups (U7, U8, U9...) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => onSelectAge('all')}
          className={`flex-none px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all ${
            selectedAge === 'all'
              ? 'bg-slate-900 text-amber-300 border-slate-900 shadow-sm'
              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
          }`}
        >
          {t.allTeams}
        </button>

        {ageGroups.map((age) => {
          const count = visibleTeams.filter((tm) => getTeamAgeGroup(tm) === age).length;
          const active = selectedAge === age;
          const label = age === 'Other' ? (language === 'zh' ? '其他' : 'Other') : age;
          return (
            <button
              key={age}
              type="button"
              onClick={() => onSelectAge(age)}
              className={`flex-none px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all flex items-center gap-1 ${
                active
                  ? 'bg-slate-900 text-amber-300 border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
              }`}
            >
              <span>{label}</span>
              <span className="text-[10px] opacity-70">({count})</span>
            </button>
          );
        })}

        {rightSlot && (
          <>
            <div className="w-px h-5 bg-slate-300 mx-0.5 flex-none" />
            {rightSlot}
          </>
        )}
      </div>

      {/* Layer 2: Multi-Select Sub-Teams (only shown when an age group is selected) */}
      {selectedAge !== 'all' && teamsInSelectedAge.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-dashed border-slate-200 animate-fade-in">
          <button
            type="button"
            onClick={onClearTeamsInAge}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
              selectedTeamIds.length === 0
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {language === 'zh'
              ? `全部 ${selectedAge === 'Other' ? '其他' : selectedAge}`
              : `All ${selectedAge}`}
          </button>

          {teamsInSelectedAge.map((team) => {
            const checked = selectedSet.has(team.id);
            return (
              <button
                key={team.id}
                type="button"
                onClick={() => onToggleTeam(team.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all flex items-center gap-1 ${
                  checked
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                }`}
              >
                <span className="text-[10px]">{checked ? '✓' : '+'}</span>
                <span className="truncate max-w-[160px]">{team.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TeamAgeFilter;
