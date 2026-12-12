import React, { useState, useRef } from 'react';
import { MatchData } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { parseAntigravityInput, autoMatchFixtureId, ParsedProFixture } from '../utils/proImportParser';

interface ProImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  matches: MatchData[];
  defaultMatchId?: string | null;
  onApply: (assignments: { matchId: string; analysis: ParsedProFixture['analysis'] }[]) => void;
}

const UNIVERSAL_AI_PROMPT = `Analyze my child's football match video/notes and output ONLY a valid JSON object matching this exact schema (no extra commentary outside JSON):
{
  "date": "YYYY-MM-DD",
  "opponent": "Opponent Name",
  "quarters": "Q1-Q4 (4Q)",
  "qCount": 4,
  "seq": 30,
  "touches": 55,
  "box": 8,
  "g": 2,
  "s": 4,
  "sot": 3,
  "a": 1,
  "kp": 2,
  "pc": 10,
  "pa": 14,
  "dw": 7,
  "da": 11,
  "carry": 8,
  "press": 14,
  "tkl": 8,
  "rec": 6,
  "noteEn": "2-sentence objective scout summary in English.",
  "noteZh": "兩句客觀廣東話/繁體中文實戰球探總結。",
  "qData": [
    { "q": "Q1", "seq": 8, "touches": 15, "box": 2, "g": 1, "s": 1, "sot": 1, "a": 0, "kp": 1, "pc": 3, "pa": 4, "dw": 2, "da": 3, "carry": 2, "press": 4, "tkl": 2, "rec": 2 }
  ],
  "ga": [
    { "q": "Q1", "time": "03:12", "type": "GOAL", "en": "Low finish into far corner", "zh": "禁區右路地波射入遠柱" }
  ],
  "improvements": [
    { "id": "drill_1", "area": "First Touch", "drill": "5-min half-turn wall pass drill before checking shoulder" }
  ]
}`;

const ProImportModal: React.FC<ProImportModalProps> = ({
  isOpen,
  onClose,
  matches,
  defaultMatchId,
  onApply,
}) => {
  const { language } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [modalTab, setModalTab] = useState<'import' | 'guide'>('import');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parsedList, setParsedList] = useState<ParsedProFixture[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const sortedMatches = [...matches]
    .filter((m) => m.status !== 'scheduled')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const processRawContent = (text: string, filename = '') => {
    setError('');
    const results = parseAntigravityInput(text, filename);
    if (results.length === 0) {
      setError(
        language === 'zh'
          ? '未能識別數據格式。請上載 Antigravity 輸出嘅 .html 球探檔案、.json 分析包或 .md 比賽報告。'
          : 'Could not recognize format. Please upload an Antigravity .html portfolio, .json package, or .md scout report.'
      );
      return;
    }

    const initialMap: Record<string, string> = {};
    results.forEach((item) => {
      if (results.length === 1 && defaultMatchId) {
        initialMap[item.key] = defaultMatchId;
      } else {
        const auto = autoMatchFixtureId(item, sortedMatches);
        initialMap[item.key] = auto || '';
      }
    });
    setParsedList(results);
    setMapping(initialMap);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      processRawContent(String(ev.target?.result || ''), file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApply = () => {
    const assignments = parsedList
      .filter((item) => mapping[item.key])
      .map((item) => ({
        matchId: mapping[item.key],
        analysis: item.analysis,
      }));
    if (assignments.length === 0) {
      setError(
        language === 'zh' ? '請至少配對一場比賽紀錄。' : 'Please map at least one fixture.'
      );
      return;
    }
    onApply(assignments);
    setParsedList([]);
    setPasteText('');
    onClose();
  };

  const matchedCount = parsedList.filter((item) => Boolean(mapping[item.key])).length;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4 animate-fade-in">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 p-4 text-white flex justify-between items-center flex-none">
          <div>
            <h2 className="font-black text-base flex items-center gap-2 text-amber-300">
              <i className="fas fa-bolt" />
              {language === 'zh' ? '匯入 AI Pro 影片數據' : 'Import AI Pro Video Telemetry'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {language === 'zh'
                ? '支援任何 AI（Gemini / ChatGPT / Claude / Antigravity）輸出之 .html / .json / .md'
                : 'Works with any AI (Gemini / ChatGPT / Claude / Antigravity) .html / .json / .md'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center"
          >
            <i className="fas fa-times" />
          </button>
        </div>

        {/* Mode Switcher: Import vs How-To Guide for all parents */}
        <div className="px-4 pt-3 pb-1 bg-white border-b border-slate-100 flex gap-2 flex-none">
          <button
            type="button"
            onClick={() => setModalTab('import')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-colors ${
              modalTab === 'import' ? 'bg-slate-900 text-amber-300' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <i className="fas fa-file-import mr-1.5" />
            {language === 'zh' ? '上載 / 貼上數據' : 'Upload / Paste'}
          </button>
          <button
            type="button"
            onClick={() => setModalTab('guide')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-colors ${
              modalTab === 'guide' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <i className="fas fa-magic mr-1.5" />
            {language === 'zh' ? '點樣用 AI 產生數據？' : 'How to Generate Data?'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {modalTab === 'guide' ? (
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-blue-900">
                <div className="font-black mb-1">
                  {language === 'zh' ? '🌟 任何家長都可以免費使用 AI Pro 數據！' : '🌟 Any parent can generate Pro Telemetry with any AI!'}
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>{language === 'zh' ? '撳下面「一鍵複製標準 Prompt」' : 'Tap "Copy Standard AI Prompt" below'}</li>
                  <li>{language === 'zh' ? '打開 Gemini / ChatGPT / Claude 或 Antigravity，上載小朋友嘅比賽影片（或貼上你的場邊觀察筆記）並貼上 Prompt' : 'Open Gemini / ChatGPT / Claude or Antigravity, upload your match clips (or sideline notes) with the prompt'}</li>
                  <li>{language === 'zh' ? '將 AI 輸出嘅 JSON 複製，返嚟「上載 / 貼上數據」分頁貼上即自動生成 6 維雷達圖及 Q1–Q4 體能分析！' : 'Copy the JSON output from AI, switch back to Upload / Paste, and apply it to any match!'}</li>
                </ol>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(UNIVERSAL_AI_PROMPT);
                    setCopiedPrompt(true);
                    setTimeout(() => setCopiedPrompt(false), 2500);
                  } catch { /* ignore */ }
                }}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md flex items-center justify-center gap-2"
              >
                <i className={`fas ${copiedPrompt ? 'fa-check' : 'fa-copy'}`} />
                {copiedPrompt
                  ? (language === 'zh' ? '已複製標準 AI Prompt！' : 'Copied Standard AI Prompt!')
                  : (language === 'zh' ? '一鍵複製標準 AI 分析 Prompt' : 'Copy Standard AI Analysis Prompt')}
              </button>
              <pre className="bg-slate-900 text-slate-200 text-[10px] p-3 rounded-xl overflow-x-auto max-h-48 font-mono">
                {UNIVERSAL_AI_PROMPT}
              </pre>
            </div>
          ) : parsedList.length === 0 ? (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 border-2 border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 rounded-2xl flex flex-col items-center justify-center gap-2 transition-colors"
              >
                <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center text-xl shadow-md">
                  <i className="fas fa-file-upload" />
                </div>
                <span className="font-black text-slate-800 text-sm">
                  {language === 'zh' ? '選擇 Antigravity 檔案上載' : 'Choose Antigravity File'}
                </span>
                <span className="text-[11px] text-slate-500">
                  .html (Scout Portfolio) · .json · .md
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,.json,.md,.txt"
                className="hidden"
                onChange={handleFileChange}
              />

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="flex-shrink mx-3 text-[10px] font-bold text-slate-400 uppercase">
                  {language === 'zh' ? '或直接貼上內容' : 'OR PASTE JSON / MARKDOWN'}
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  language === 'zh'
                    ? '貼上 Antigravity 輸出嘅 JSON 或 Markdown 球探報告…'
                    : 'Paste Antigravity JSON or Markdown scout report...'
                }
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-800 outline-none focus:border-blue-500"
              />
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => processRawContent(pasteText)}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl disabled:opacity-40"
              >
                {language === 'zh' ? '解析貼上內容' : 'Parse Pasted Data'}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                <span className="text-xs font-bold text-emerald-800">
                  <i className="fas fa-check-circle mr-1.5" />
                  {language === 'zh'
                    ? `成功讀取 ${parsedList.length} 場 Pro 數據（已自動配對 ${matchedCount} 場）`
                    : `Detected ${parsedList.length} fixture(s) (${matchedCount} auto-matched)`}
                </span>
                <button
                  onClick={() => setParsedList([])}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline"
                >
                  {language === 'zh' ? '重選' : 'Reset'}
                </button>
              </div>

              {parsedList.map((item) => {
                const matchedId = mapping[item.key] || '';
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-xl border ${
                      matchedId ? 'border-emerald-200 bg-white' : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div>
                        <div className="text-xs font-black text-slate-800">
                          {item.displayDate} · vs {item.opponent}
                        </div>
                        <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                          ⚽ {item.analysis.g}G · 👟 {item.analysis.a}A · {item.analysis.touches} Touches ({item.analysis.box} Box) · {item.analysis.press} Press
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          matchedId ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {matchedId
                          ? (language === 'zh' ? '已配對' : 'Matched')
                          : (language === 'zh' ? '待選擇' : 'Unmatched')}
                      </span>
                    </div>

                    <select
                      value={matchedId}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [item.key]: e.target.value }))
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-semibold outline-none focus:border-blue-500"
                    >
                      <option value="">
                        {language === 'zh' ? '— 跳過此場（不匯入）—' : '— Skip this fixture —'}
                      </option>
                      {sortedMatches.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.date} · vs {m.opponent} ({m.scoreMyTeam}-{m.scoreOpponent})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        {parsedList.length > 0 && (
          <div className="p-4 border-t border-slate-100 bg-white flex gap-2 flex-none">
            <button
              onClick={onClose}
              className="px-4 py-3 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold"
            >
              {language === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button
              onClick={handleApply}
              disabled={matchedCount === 0}
              className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md disabled:opacity-40 flex items-center justify-center gap-2"
            >
              <i className="fas fa-check" />
              {language === 'zh'
                ? `套用 Pro 數據至 ${matchedCount} 場比賽`
                : `Apply Pro Telemetry to ${matchedCount} Match(es)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProImportModal;
