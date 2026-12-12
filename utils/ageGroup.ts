import { MatchData, Team } from '../types';
import { getTeamById } from './colors';

/**
 * Resolves a team's age group (e.g. "U7", "U8", "U9").
 * Uses explicit `team.ageGroup` if set, otherwise auto-detects from `team.name`.
 */
export function getTeamAgeGroup(team?: Team | null): string {
  if (!team) return 'Other';
  if (team.ageGroup && team.ageGroup.trim()) return team.ageGroup.trim().toUpperCase();
  const m = team.name?.match(/\bU\s?(\d{1,2})\b/i);
  if (m) return `U${m[1]}`;
  return 'Other';
}

export function getAvailableAgeGroups(teams: Team[], showArchived = false): string[] {
  const visible = teams.filter((t) => showArchived || !t.isArchived);
  const set = new Set<string>();
  visible.forEach((t) => set.add(getTeamAgeGroup(t)));
  return Array.from(set).sort((a, b) => {
    if (a === 'Other') return 1;
    if (b === 'Other') return -1;
    const na = parseInt(a.replace(/\D/g, ''), 10) || 99;
    const nb = parseInt(b.replace(/\D/g, ''), 10) || 99;
    return na - nb;
  });
}

export function filterMatchesByAgeAndTeams(
  matches: MatchData[],
  teams: Team[],
  selectedAge: string,
  selectedTeamIds: string[],
  showArchived = false
): MatchData[] {
  let result = matches;
  if (!showArchived) {
    result = result.filter((m) => {
      const team = getTeamById(teams, m.teamId);
      return !team.isArchived;
    });
  }
  if (selectedAge !== 'all') {
    result = result.filter((m) => {
      const team = getTeamById(teams, m.teamId);
      return getTeamAgeGroup(team) === selectedAge;
    });
    if (selectedTeamIds.length > 0) {
      const idSet = new Set(selectedTeamIds);
      result = result.filter((m) => idSet.has(m.teamId));
    }
  }
  return result;
}
